import {
  QueueFrom,
  QueueSortType,
  QueueStatus,
  type ResponseQueueModel,
  type SettingQueue,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Empty,
  Input,
  SimpleTooltip,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  UserMinus,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { useMemo, useState } from 'react'

import { QueueActionDialogs, QueueEditItemDialog, QueueMemberBadges } from './QueueListDialogs'
import {
  formatQueueCopyText,
  formatQueueShortTime,
  formatRelativeQueueTime,
  isSameDayMs,
} from './types'

const SORT_OPTIONS = [
  { label: '时间', value: QueueSortType.TimeFirst },
  { label: '付费', value: QueueSortType.PaymentFist },
  { label: '舰长', value: QueueSortType.GuardFirst },
  { label: '粉丝牌', value: QueueSortType.FansMedalFirst },
]

const TEAM_SIZE_PRESETS = [1, 2, 3, 4, 5]

interface WaitingCarGroup {
  carNumber: number
  startIndex: number
  items: ResponseQueueModel[]
}

export interface QueueListTabProps {
  unfilteredQueue: ResponseQueueModel[]
  historyItems: ResponseQueueModel[]
  settings: SettingQueue
  teamSize: number
  isLoading: boolean
  operatingIds: number[]
  canBlock: boolean
  isReverse: boolean
  onTeamSizeChange: (size: number) => Promise<void>
  onSortTypeChange: (sortType: QueueSortType) => Promise<void>
  onReverseChange: (reverse: boolean) => Promise<void>
  onResetOrder: () => Promise<void>
  onAddManual: (name: string, content: string) => Promise<boolean>
  onInjectMock: () => Promise<void>
  onNextBatch: () => Promise<void>
  onFinishAndNextBatch: () => Promise<void>
  onReplaceMember: (item: ResponseQueueModel, action: 'cancel' | 'defer') => Promise<void>
  onUpdateStatus: (
    item: ResponseQueueModel,
    status: QueueStatus,
    refundPoint?: boolean,
  ) => Promise<void>
  onBatchUpdateStatus: (
    ids: number[],
    status: QueueStatus,
    refundPoint?: boolean,
  ) => Promise<boolean>
  onDeactivateAll: (refundPoint: boolean) => Promise<void>
  onPinItem: (item: ResponseQueueModel) => Promise<void>
  onMoveItem: (item: ResponseQueueModel, dir: 'up' | 'down') => Promise<void>
  onUpdateItem: (
    id: number,
    payload: { content: string | null; userName: string | null },
  ) => Promise<boolean>
  onBlockUser: (item: ResponseQueueModel) => Promise<void>
  onOpenHistory: () => void
  onOpenSettings: () => void
}

async function copyText(text: string, message: string) {
  await navigator.clipboard.writeText(text)
  toast.success(message)
}

export function QueueListTab(props: QueueListTabProps) {
  const {
    unfilteredQueue,
    historyItems,
    settings,
    teamSize,
    isLoading,
    operatingIds,
    canBlock,
    isReverse,
  } = props

  const [manualName, setManualName] = useState('')
  const [manualContent, setManualContent] = useState('')
  const [addingManual, setAddingManual] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const [cancelAllOpen, setCancelAllOpen] = useState(false)
  const [batchCancelOpen, setBatchCancelOpen] = useState(false)
  const [editItem, setEditItem] = useState<ResponseQueueModel | null>(null)
  const [cancelItem, setCancelItem] = useState<ResponseQueueModel | null>(null)
  const [blockTarget, setBlockTarget] = useState<ResponseQueueModel | null>(null)

  const filteredQueue = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase()
    if (!kw) return unfilteredQueue
    return unfilteredQueue.filter(
      (q) =>
        (q.user?.name ?? '').toLowerCase().includes(kw) ||
        (q.content ?? '').toLowerCase().includes(kw),
    )
  }, [searchTerm, unfilteredQueue])

  const progressingItems = useMemo(
    () => filteredQueue.filter((q) => q.status === QueueStatus.Progressing),
    [filteredQueue],
  )
  const waitingItems = useMemo(
    () => filteredQueue.filter((q) => q.status === QueueStatus.Waiting),
    [filteredQueue],
  )
  const unfilteredProgressingCount = useMemo(
    () => unfilteredQueue.filter((q) => q.status === QueueStatus.Progressing).length,
    [unfilteredQueue],
  )
  const unfilteredWaitingCount = useMemo(
    () => unfilteredQueue.filter((q) => q.status === QueueStatus.Waiting).length,
    [unfilteredQueue],
  )

  const todayFinished = useMemo(
    () =>
      historyItems
        .filter((q) => q.status === QueueStatus.Finish && isSameDayMs(q.finishAt))
        .toSorted((a, b) => (b.finishAt ?? b.createAt) - (a.finishAt ?? a.createAt)),
    [historyItems],
  )

  const hasCustomOrder = useMemo(
    () => unfilteredQueue.some((q) => q.sortOrder !== null && q.sortOrder !== undefined),
    [unfilteredQueue],
  )

  const isTeamMode = teamSize > 1
  const currentBatchNo = useMemo(() => {
    const nums = progressingItems.map((q) => q.batchNo ?? 0).filter((n) => n > 0)
    return nums.length > 0 ? Math.max(...nums) : null
  }, [progressingItems])

  const remainingTeamSlots = Math.max(0, teamSize - unfilteredProgressingCount)
  const nextPullCount = Math.min(remainingTeamSlots, unfilteredWaitingCount)

  const waitingCarGroups = useMemo<WaitingCarGroup[]>(() => {
    if (!isTeamMode || searchTerm.trim()) return []
    const groups: WaitingCarGroup[] = []
    for (let i = 0; i < waitingItems.length; i += teamSize) {
      groups.push({
        carNumber: Math.floor(i / teamSize) + 1,
        startIndex: i,
        items: waitingItems.slice(i, i + teamSize),
      })
    }
    return groups
  }, [isTeamMode, searchTerm, teamSize, waitingItems])

  const validSelectedIds = useMemo(() => {
    const validSet = new Set(unfilteredQueue.map((q) => q.id))
    return selectedIds.filter((id) => validSet.has(id))
  }, [selectedIds, unfilteredQueue])

  const hasRefundableActive = useMemo(
    () => unfilteredQueue.some((q) => (q.pointCost ?? 0) > 0 && !q.pointRefunded),
    [unfilteredQueue],
  )
  const hasRefundableSelected = useMemo(() => {
    const set = new Set(validSelectedIds)
    return unfilteredQueue.some((q) => set.has(q.id) && (q.pointCost ?? 0) > 0 && !q.pointRefunded)
  }, [unfilteredQueue, validSelectedIds])

  const eligibilitySummary = useMemo(() => {
    const guards: string[] = []
    if (settings.needJianzhang) guards.push('舰长')
    if (settings.needTidu) guards.push('提督')
    if (settings.needZongdu) guards.push('总督')
    const parts: string[] = []
    if (guards.length > 0) parts.push(guards.join('/'))
    if ((settings.fanMedalMinLevel ?? 0) > 0) parts.push(`粉丝牌≥${settings.fanMedalMinLevel}级`)
    return parts.length > 0 ? parts.join(' · ') : '无门槛'
  }, [settings])

  const handleAddManual = async () => {
    if (addingManual || !manualName.trim()) return
    setAddingManual(true)
    try {
      const ok = await props.onAddManual(manualName.trim(), manualContent.trim())
      if (ok) {
        setManualName('')
        setManualContent('')
      }
    } finally {
      setAddingManual(false)
    }
  }

  const canMoveUp = (index: number) => {
    if (searchTerm.trim() || index <= 0 || index >= waitingItems.length) return false
    return Boolean(waitingItems[index]?.isPinned) === Boolean(waitingItems[index - 1]?.isPinned)
  }

  const canMoveDown = (index: number) => {
    if (searchTerm.trim() || index < 0 || index >= waitingItems.length - 1) return false
    return Boolean(waitingItems[index]?.isPinned) === Boolean(waitingItems[index + 1]?.isPinned)
  }

  const renderWaitingRow = (item: ResponseQueueModel, displayIndex: number, arrayIdx: number) => {
    const busy = isLoading || operatingIds.includes(item.id)
    const isTeamFull = unfilteredProgressingCount >= teamSize
    const isChecked = validSelectedIds.includes(item.id)
    const canBlockItem =
      canBlock &&
      (item.from === QueueFrom.Danmaku ||
        item.from === QueueFrom.Gift ||
        item.from === QueueFrom.SC) &&
      Boolean(item.user?.uid || item.user?.oid)

    return (
      <div
        key={item.id}
        className="flex items-center justify-between gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-xs transition-colors hover:bg-muted/30"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {selectionMode ? (
            <Checkbox
              checked={isChecked}
              aria-label="选择排队记录"
              onCheckedChange={(checked) => {
                if (checked) {
                  setSelectedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]))
                } else {
                  setSelectedIds((prev) => prev.filter((id) => id !== item.id))
                }
              }}
            />
          ) : null}

          <span className="size-6 rounded bg-sky-600/15 text-sky-600 dark:text-sky-400 font-mono font-semibold flex-center shrink-0">
            {displayIndex}
          </span>

          <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
            <SimpleTooltip
              content={
                item.user?.uid ? `UID: ${item.user.uid}` : `OpenID: ${item.user?.oid || '手动添加'}`
              }
            >
              <span className="font-medium text-sm text-foreground truncate cursor-help">
                {item.user?.name || '未知用户'}
              </span>
            </SimpleTooltip>

            <QueueMemberBadges
              item={item}
              showPayment={settings.showPayment}
              showFanMedal={settings.showFanMadelInfo}
            />

            {item.content ? (
              <SimpleTooltip content={`单击复制备注：${item.content}`}>
                <Button
                  variant="outline"
                  size="xs"
                  className="max-w-52 font-normal"
                  onClick={() => void copyText(item.content!, `已复制备注「${item.content}」`)}
                >
                  <span className="truncate">{item.content}</span>
                  <Copy className="size-3 text-muted-foreground" />
                </Button>
              </SimpleTooltip>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground mr-1 tabular-nums">
            {formatRelativeQueueTime(item.createAt)}
          </span>

          <SimpleTooltip content="编辑备注 / 游戏 ID">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={busy}
              aria-label="编辑备注"
              onClick={() => setEditItem(item)}
            >
              <Pencil className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content={item.isPinned ? '取消置顶' : '置顶到等待首位'}>
            <Button
              variant={item.isPinned ? 'secondary' : 'ghost'}
              size="icon-xs"
              disabled={busy}
              aria-label={item.isPinned ? '取消置顶' : '置顶'}
              onClick={() => void props.onPinItem(item)}
            >
              {item.isPinned ? (
                <PinOff className="size-3.5 text-primary" />
              ) : (
                <Pin className="size-3.5" />
              )}
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="上移一位">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={!canMoveUp(arrayIdx) || busy}
              aria-label="上移"
              onClick={() => void props.onMoveItem(item, 'up')}
            >
              <ArrowUp className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="下移一位">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={!canMoveDown(arrayIdx) || busy}
              aria-label="下移"
              onClick={() => void props.onMoveItem(item, 'down')}
            >
              <ArrowDown className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip
            content={
              isTeamFull
                ? `当前车队已满（${unfilteredProgressingCount}/${teamSize}）`
                : isTeamMode
                  ? '拉入本局车队'
                  : '开始处理'
            }
          >
            <Button
              variant="default"
              size="icon-xs"
              disabled={isTeamFull || busy}
              aria-label="开始处理"
              onClick={() => void props.onUpdateStatus(item, QueueStatus.Progressing)}
            >
              <Play className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="标记为已完成">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={busy}
              aria-label="标记已完成"
              onClick={() => void props.onUpdateStatus(item, QueueStatus.Finish)}
            >
              <Check className="size-3.5 text-emerald-600" />
            </Button>
          </SimpleTooltip>

          {canBlockItem ? (
            <SimpleTooltip content="拉黑用户并取消">
              <Button
                variant="ghost"
                size="icon-xs"
                disabled={busy}
                aria-label="拉黑观众"
                onClick={() => setBlockTarget(item)}
              >
                <Ban className="size-3.5 text-amber-600" />
              </Button>
            </SimpleTooltip>
          ) : null}

          <SimpleTooltip content="取消此排队">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={busy}
              aria-label="取消排队"
              onClick={() => setCancelItem(item)}
            >
              <X className="size-3.5 text-destructive" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
      <div className="space-y-3 min-w-0">
        {/* 顶部工具栏 */}
        <Card>
          <CardContent className="p-3 space-y-2.5">
            <div className="flex-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="brand">等待: {unfilteredWaitingCount}</Badge>
                <Badge variant="success">今日完成: {todayFinished.length}</Badge>
                <span className="text-xs text-muted-foreground">
                  活跃 {unfilteredQueue.length} 人
                </span>
                {hasCustomOrder ? (
                  <Badge
                    variant="secondary"
                    size="xs"
                  >
                    已手动调序
                  </Badge>
                ) : null}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">每车人数:</span>
                  <ToggleGroup
                    value={TEAM_SIZE_PRESETS.includes(teamSize) ? [String(teamSize)] : []}
                    disabled={isLoading}
                    onValueChange={(vals) => {
                      const next = vals[0]
                      if (next) void props.onTeamSizeChange(Number(next))
                    }}
                  >
                    {TEAM_SIZE_PRESETS.map((preset) => (
                      <ToggleGroupItem
                        key={preset}
                        value={String(preset)}
                        variant="outline"
                        size="sm"
                      >
                        {preset === 1 ? '单人' : `${preset}人`}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  {!TEAM_SIZE_PRESETS.includes(teamSize) ? (
                    <Badge
                      variant="secondary"
                      size="xs"
                    >
                      {teamSize}人车
                    </Badge>
                  ) : null}
                </div>

                <Button
                  variant="outline"
                  disabled={filteredQueue.length === 0}
                  onClick={() =>
                    void copyText(
                      formatQueueCopyText(filteredQueue),
                      `已复制 ${filteredQueue.length} 位排队观众名单`,
                    )
                  }
                >
                  <Copy className="size-3.5" />
                  复制名单
                </Button>

                <Button
                  variant={selectionMode ? 'default' : 'outline'}
                  disabled={!selectionMode && unfilteredQueue.length === 0}
                  onClick={() => {
                    setSelectionMode((v) => !v)
                    setSelectedIds([])
                  }}
                >
                  {selectionMode ? '退出批量' : '批量管理'}
                </Button>

                <Button
                  variant="outline"
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                  disabled={unfilteredQueue.length === 0}
                  onClick={() => setCancelAllOpen(true)}
                >
                  全部取消
                </Button>
              </div>
            </div>

            <div className="flex-between gap-2.5 flex-wrap pt-2 border-t border-border/60">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Input
                  value={manualName}
                  placeholder="手动添加观众昵称"
                  className="w-36"
                  onChange={(e) => setManualName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddManual()
                  }}
                />
                <Input
                  value={manualContent}
                  placeholder="可选：游戏 ID / 备注"
                  className="w-40"
                  onChange={(e) => setManualContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddManual()
                  }}
                />
                <Button
                  disabled={addingManual || !manualName.trim()}
                  onClick={() => void handleAddManual()}
                >
                  添加
                </Button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative w-44">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={searchTerm}
                    placeholder="搜索用户或游戏 ID..."
                    className="pl-8 pr-7"
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  {searchTerm ? (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="清空搜索"
                      className="absolute right-1 top-1/2 -translate-y-1/2"
                      onClick={() => setSearchTerm('')}
                    >
                      <X className="size-3" />
                    </Button>
                  ) : null}
                </div>

                <ToggleGroup
                  value={[String(settings.sortType ?? QueueSortType.TimeFirst)]}
                  disabled={isLoading}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next !== undefined) {
                      void props.onSortTypeChange(Number(next) as QueueSortType)
                    }
                  }}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <ToggleGroupItem
                      key={opt.value}
                      value={String(opt.value)}
                      variant="outline"
                      size="sm"
                    >
                      {opt.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>

                <label className="flex items-center gap-1.5 cursor-pointer text-xs select-none">
                  <Checkbox
                    checked={isReverse}
                    disabled={isLoading}
                    onCheckedChange={(v) => void props.onReverseChange(Boolean(v))}
                  />
                  <span>倒序</span>
                </label>

                {hasCustomOrder ? (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isLoading}
                    onClick={() => void props.onResetOrder()}
                  >
                    <RotateCcw className="size-3" />
                    恢复规则排序
                  </Button>
                ) : null}
              </div>
            </div>

            {selectionMode ? (
              <div className="flex-between gap-2 flex-wrap rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">
                    已选择 {validSelectedIds.length} 位观众
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setSelectedIds(waitingItems.map((q) => q.id))}
                  >
                    全选等待中 ({waitingItems.length})
                  </Button>
                  {validSelectedIds.length > 0 ? (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedIds([])}
                    >
                      清空选择
                    </Button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="xs"
                    disabled={validSelectedIds.length === 0 || isLoading}
                    onClick={async () => {
                      const ok = await props.onBatchUpdateStatus(
                        validSelectedIds,
                        QueueStatus.Progressing,
                      )
                      if (ok) {
                        setSelectedIds([])
                        setSelectionMode(false)
                      }
                    }}
                  >
                    <Play className="size-3" />
                    批量拉入本局
                  </Button>
                  <Button
                    size="xs"
                    variant="brand"
                    disabled={validSelectedIds.length === 0 || isLoading}
                    onClick={async () => {
                      const ok = await props.onBatchUpdateStatus(
                        validSelectedIds,
                        QueueStatus.Finish,
                      )
                      if (ok) {
                        setSelectedIds([])
                        setSelectionMode(false)
                      }
                    }}
                  >
                    批量标记已完成
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    className="border-destructive/40 text-destructive hover:bg-destructive/10"
                    disabled={validSelectedIds.length === 0 || isLoading}
                    onClick={() => setBatchCancelOpen(true)}
                  >
                    批量取消
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* 本局车队驾驶舱 */}
        {progressingItems.length > 0 ? (
          <Card className="border-emerald-500/40 bg-emerald-500/[0.03]">
            <CardContent className="p-3.5 space-y-3">
              <div className="flex-between gap-2.5 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="size-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="text-sm font-semibold text-foreground">
                    {isTeamMode ? '本局车队' : '正在进行'}
                  </span>
                  <Badge
                    variant="success"
                    size="xs"
                  >
                    {progressingItems.length} / {teamSize} 人
                  </Badge>
                  {currentBatchNo ? (
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      第 {currentBatchNo} 车
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void copyText(
                        formatQueueCopyText(progressingItems),
                        `已复制 ${progressingItems.length} 位本局成员名单`,
                      )
                    }
                  >
                    <Copy className="size-3" />
                    复制本队
                  </Button>

                  {nextPullCount > 0 ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isLoading}
                      onClick={() => void props.onNextBatch()}
                    >
                      <Users className="size-3" />
                      补满本队 (+{nextPullCount})
                    </Button>
                  ) : null}

                  <Button
                    size="xs"
                    variant="brand"
                    disabled={isLoading}
                    onClick={() => void props.onFinishAndNextBatch()}
                  >
                    <Check className="size-3" />
                    {unfilteredWaitingCount > 0
                      ? isTeamMode
                        ? `结束本局并拉下一队 (${Math.min(teamSize, unfilteredWaitingCount)}人)`
                        : '完成并切下一位'
                      : isTeamMode
                        ? '全员标记完成'
                        : '标记完成'}
                  </Button>
                </div>
              </div>

              <div
                className={`grid gap-2 ${isTeamMode ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}
              >
                {progressingItems.map((item, idx) => {
                  const busy = isLoading || operatingIds.includes(item.id)
                  return (
                    <div
                      key={`party-${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-background px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                        <span className="size-5 rounded-md bg-emerald-600 text-white text-xs font-mono font-bold flex-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-sm text-foreground truncate max-w-36">
                          {item.user?.name || '未知用户'}
                        </span>
                        <QueueMemberBadges
                          item={item}
                          showPayment={settings.showPayment}
                          showFanMedal={settings.showFanMadelInfo}
                        />
                        {item.content ? (
                          <SimpleTooltip content={`单击复制备注：${item.content}`}>
                            <Button
                              variant="outline"
                              size="xs"
                              className="max-w-48 font-normal"
                              onClick={() =>
                                void copyText(item.content!, `已复制「${item.content}」`)
                              }
                            >
                              <span className="truncate">{item.content}</span>
                              <Copy className="size-3" />
                            </Button>
                          </SimpleTooltip>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <SimpleTooltip content="暂离顺延到下一车后，并自动补位">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={busy}
                            aria-label="暂离顺延并补位"
                            onClick={() => void props.onReplaceMember(item, 'defer')}
                          >
                            <Clock className="size-3.5 text-amber-600" />
                          </Button>
                        </SimpleTooltip>

                        <SimpleTooltip content="踢出/取消本席位并自动补位">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={busy}
                            aria-label="取消并补位"
                            onClick={() => void props.onReplaceMember(item, 'cancel')}
                          >
                            <UserMinus className="size-3.5 text-destructive" />
                          </Button>
                        </SimpleTooltip>

                        <SimpleTooltip content="退回等待队列">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={busy}
                            aria-label="退回等待"
                            onClick={() => void props.onUpdateStatus(item, QueueStatus.Waiting)}
                          >
                            <Pause className="size-3.5" />
                          </Button>
                        </SimpleTooltip>

                        <SimpleTooltip content="单独标记完成">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={busy}
                            aria-label="单独标记完成"
                            onClick={() => void props.onUpdateStatus(item, QueueStatus.Finish)}
                          >
                            <Check className="size-3.5 text-emerald-600" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* 等待队列 */}
        <Card>
          <CardContent className="p-3 space-y-3">
            {waitingItems.length > 0 ? (
              <div className="flex-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground text-sm">等待队列</span>
                  <span>共 {waitingItems.length} 人</span>
                  {isTeamMode ? (
                    <span>· 预计 {Math.ceil(waitingItems.length / teamSize)} 车</span>
                  ) : null}
                </div>

                {progressingItems.length === 0 ? (
                  <Button
                    size="xs"
                    disabled={isLoading}
                    onClick={() => void props.onNextBatch()}
                  >
                    <ArrowRight className="size-3" />
                    {isTeamMode
                      ? `拉下一队上车 (${Math.min(teamSize, waitingItems.length)}人)`
                      : '开始处理首位'}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {waitingItems.length > 0 && isTeamMode && !searchTerm.trim() ? (
              <div className="space-y-3">
                {waitingCarGroups.map((group) => (
                  <div
                    key={`car-${group.carNumber}`}
                    className={`space-y-2 rounded-lg p-2.5 border ${
                      group.carNumber === 1
                        ? 'border-sky-500/35 bg-sky-500/[0.03]'
                        : 'border-border/60 bg-muted/15'
                    }`}
                  >
                    <div className="flex-between gap-2 text-xs px-0.5">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={group.carNumber === 1 ? 'default' : 'secondary'}
                          size="xs"
                        >
                          {group.carNumber === 1 ? '下一车准备中' : `第 ${group.carNumber} 车`}
                        </Badge>
                        <span className="text-muted-foreground font-mono tabular-nums">
                          {group.items.length} / {teamSize} 人
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() =>
                            void copyText(
                              formatQueueCopyText(group.items),
                              `已复制第 ${group.carNumber} 车名单`,
                            )
                          }
                        >
                          <Copy className="size-3" />
                          复制本车
                        </Button>
                        {group.carNumber === 1 && progressingItems.length === 0 ? (
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={isLoading}
                            onClick={() => void props.onNextBatch()}
                          >
                            <RefreshCw className="size-3" />
                            整车拉上车
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {group.items.map((queueData, localIdx) =>
                        renderWaitingRow(
                          queueData,
                          group.startIndex + localIdx + 1,
                          group.startIndex + localIdx,
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : waitingItems.length > 0 ? (
              <div className="space-y-2">
                {waitingItems.map((queueData, index) =>
                  renderWaitingRow(queueData, index + 1, index),
                )}
              </div>
            ) : progressingItems.length > 0 ? (
              <div className="text-center py-6 text-xs text-muted-foreground">
                当前暂无其他等待排队的观众
              </div>
            ) : (
              <Empty
                title={searchTerm ? '没有匹配当前关键词的排队观众' : '当前排队队列为空'}
                description={
                  searchTerm ? '可尝试清空关键词查看全部成员' : '等待观众发送弹幕或送礼加入'
                }
                action={
                  searchTerm ? (
                    <Button
                      variant="outline"
                      onClick={() => setSearchTerm('')}
                    >
                      清除筛选
                    </Button>
                  ) : null
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* 右侧驾驶舱卡片 */}
      <div className="space-y-3">
        <Card>
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-600" />
              今日已完成
              <Badge
                variant="secondary"
                size="xs"
              >
                {todayFinished.length}
              </Badge>
            </CardTitle>
            <Button
              variant="ghost"
              size="xs"
              onClick={props.onOpenHistory}
            >
              历史统计
            </Button>
          </CardHeader>
          <CardContent>
            {todayFinished.length > 0 ? (
              <div className="divide-y divide-border">
                {todayFinished.slice(0, 8).map((item) => (
                  <div
                    key={item.id}
                    className="flex-between gap-2 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-medium text-foreground truncate">
                        {item.user?.name || '未知用户'}
                      </span>
                      {item.content ? (
                        <span className="text-muted-foreground truncate">· {item.content}</span>
                      ) : null}
                    </div>
                    <span className="font-mono tabular-nums text-muted-foreground shrink-0">
                      {formatQueueShortTime(item.finishAt)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-muted-foreground">
                今日暂无已完成排队记录
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-semibold">排队规则概况</CardTitle>
            <Button
              variant="ghost"
              size="xs"
              onClick={props.onOpenSettings}
            >
              调整规则
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex-between">
              <span className="text-muted-foreground">消队模式</span>
              <Badge
                variant={teamSize > 1 ? 'default' : 'secondary'}
                size="xs"
              >
                {teamSize > 1 ? `每车 ${teamSize} 人组队` : '单人模式'}
              </Badge>
            </div>
            <div className="flex-between">
              <span className="text-muted-foreground">弹幕 / 礼物触发</span>
              <Badge
                variant={settings.keyword?.trim() ? 'success' : 'secondary'}
                size="xs"
              >
                {settings.keyword?.trim()
                  ? `关键词「${settings.keyword.trim()}」`
                  : settings.allowGift
                    ? '仅礼物触发'
                    : '仅手动'}
              </Badge>
            </div>
            {settings.allowSC ? (
              <div className="flex-between">
                <span className="text-muted-foreground">SC 排队</span>
                <Badge
                  variant="warning"
                  size="xs"
                >
                  {(settings.minSCPrice ?? 0) > 0 ? `≥ ¥${settings.minSCPrice}` : '任意 SC'}
                </Badge>
              </div>
            ) : null}
            <div className="flex-between">
              <span className="text-muted-foreground">网页自助排队</span>
              <Badge
                variant={settings.allowFromWeb ? 'success' : 'secondary'}
                size="xs"
              >
                {settings.allowFromWeb ? '开启' : '未开启'}
              </Badge>
            </div>
            <div className="flex-between">
              <span className="text-muted-foreground">准入门槛</span>
              <span className="text-foreground font-medium">{eligibilitySummary}</span>
            </div>
            <div className="flex-between">
              <span className="text-muted-foreground">积分入队 / 插队</span>
              <span className="font-mono text-foreground">
                {settings.enablePointJoin ? `${settings.pointJoinCost ?? 0} 积分` : '免费'} /{' '}
                {settings.allowPointPriority
                  ? `${settings.pointPriorityCost ?? 0} 积分插队`
                  : '未开启'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
              <Zap className="size-3.5 text-amber-500" />
              快捷测试
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              className="w-full justify-center"
              onClick={() => void props.onInjectMock()}
            >
              <UserPlus className="size-3.5" />
              注入测试观众 (+1)
            </Button>
          </CardContent>
        </Card>
      </div>

      <QueueEditItemDialog
        item={editItem}
        isLoading={isLoading}
        onClose={() => setEditItem(null)}
        onSave={props.onUpdateItem}
      />

      <QueueActionDialogs
        cancelItem={cancelItem}
        onCloseCancelItem={() => setCancelItem(null)}
        onConfirmCancelItem={(item, refund) =>
          props.onUpdateStatus(item, QueueStatus.Cancel, refund)
        }
        blockTarget={blockTarget}
        onCloseBlockTarget={() => setBlockTarget(null)}
        onConfirmBlockTarget={props.onBlockUser}
        cancelAllOpen={cancelAllOpen}
        onCancelAllOpenChange={setCancelAllOpen}
        activeCount={unfilteredQueue.length}
        hasRefundableActive={hasRefundableActive}
        onConfirmCancelAll={async (refund) => {
          await props.onDeactivateAll(refund)
          setSelectedIds([])
          setSelectionMode(false)
        }}
        batchCancelOpen={batchCancelOpen}
        onBatchCancelOpenChange={setBatchCancelOpen}
        selectedIds={validSelectedIds}
        hasRefundableSelected={hasRefundableSelected}
        onConfirmBatchCancel={async (refund) => {
          const ok = await props.onBatchUpdateStatus(validSelectedIds, QueueStatus.Cancel, refund)
          if (ok) {
            setSelectedIds([])
            setSelectionMode(false)
          }
        }}
      />
    </div>
  )
}
