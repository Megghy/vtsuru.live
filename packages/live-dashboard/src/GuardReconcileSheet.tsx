import type {
  ReconcileRequest,
  SyncRequest,
  ReconcileEntry,
  ReconcileResponse,
  StreamItemInput,
  SyncResponse,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
  Empty,
  FormField,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import dayjs from 'dayjs'
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  CloudDownload,
  Loader2,
  RotateCcw,
  ShieldAlert,
  UploadCloud,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { DateRangeBar, type DatePresetOption } from './DateRangeBar'

const AVATAR_URL = 'https://workers.vrp.moe/api/bilibili/avatar/'
const formatDateTime = (time: number) => dayjs(time).format('YYYY-MM-DD HH:mm:ss')
const formatDateYmd = (date: Date) => dayjs(date).format('YYYY-MM-DD')

export interface GuardReconcileSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialStartDate: string
  initialEndDate: string
  isDemoMode: boolean
  onSynced: () => void
  reconcile: (request: ReconcileRequest, signal?: AbortSignal) => Promise<ReconcileResponse>
  sync: (request: SyncRequest) => Promise<SyncResponse>
  loadStream?: (options: {
    startDate: string
    endDate: string
    signal: AbortSignal
    onProgress: (text: string) => void
  }) => Promise<StreamItemInput[]>
}

const RECONCILE_PRESETS: DatePresetOption[] = [
  { value: '7d', label: '近 7 天' },
  { value: 'thisMonth', label: '本月' },
  { value: 'lastMonth', label: '上月' },
]

function guardBadgeVariant(msg: string): 'destructive' | 'default' | 'secondary' {
  if (msg === '总督') return 'destructive'
  if (msg === '提督') return 'default'
  return 'secondary'
}

function formatDiff(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return ''
  if (sec === 0) return '时间一致'
  const sign = sec > 0 ? '+' : '-'
  const abs = Math.abs(sec)
  return abs >= 60 ? `${sign}${Math.floor(abs / 60)}分${abs % 60}秒` : `${sign}${abs}秒`
}

function matchReasonLabel(reason: string): string {
  switch (reason) {
    case 'uid':
      return 'UID 一致'
    case 'auth_openid':
      return '认证账号对齐'
    case 'uname_time':
      return '昵称与时间一致'
    default:
      return '已匹配'
  }
}

function buildDemoReconcileResult(): ReconcileResponse {
  const now = Date.now()
  return {
    existingCount: 2,
    timeWindowSeconds: 120,
    matched: [
      {
        streamItem: {
          streamKey: 'demo-stream-matched-1',
          uid: 100101,
          uname: '星尘旅人',
          guardLevel: 3,
          msg: '舰长',
          time: now - 3600_000,
          num: 1,
          price: 138,
          hamster: 1380,
        },
        status: 'matched',
        matchReason: 'uid',
        timeDiffSeconds: 0,
      },
    ],
    needsConfirm: [
      {
        streamItem: {
          streamKey: 'demo-stream-confirm-1',
          uid: 100888,
          uname: '新昵称旅人',
          guardLevel: 3,
          msg: '舰长',
          time: now - 86_400_000,
          num: 1,
          price: 138,
          hamster: 1380,
        },
        status: 'needs_confirm',
        matchReason: 'uname_time',
        timeDiffSeconds: 18,
        matchedEvent: {
          id: 9010,
          type: 0,
          uname: '旧昵称旅人',
          uid: 0,
          uface: '',
          msg: '舰长',
          time: now - 86_400_000 - 18_000,
          num: 1,
          price: 138,
          guard_level: 3,
          fans_medal_level: 10,
          fans_medal_name: '星尘',
          fans_medal_wearing_status: true,
        },
      },
    ],
    missing: [
      {
        streamItem: {
          streamKey: 'demo-stream-missing-1',
          uid: 100999,
          uname: '补录示范舰长',
          guardLevel: 3,
          msg: '舰长',
          time: now - 7200_000,
          num: 1,
          price: 138,
          hamster: 1380,
        },
        status: 'missing',
        matchReason: 'missing',
        timeDiffSeconds: null,
      },
    ],
  }
}

export function GuardReconcileSheet({
  open,
  onOpenChange,
  initialStartDate,
  initialEndDate,
  isDemoMode,
  onSynced,
  reconcile,
  sync,
  loadStream,
}: GuardReconcileSheetProps) {
  const [preset, setPreset] = useState('thisMonth')
  const [startDate, setStartDate] = useState(initialStartDate)
  const [endDate, setEndDate] = useState(initialEndDate)
  const [timeWindowSec, setTimeWindowSec] = useState('120')
  const [rawItemsJson, setRawItemsJson] = useState('')
  const [activeTab, setActiveTab] = useState<'confirm' | 'missing' | 'matched'>('missing')

  const [reconciling, setReconciling] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [progress, setProgress] = useState('')
  const pendingRequest = useRef<AbortController | null>(null)
  const [lastRequest, setLastRequest] = useState<ReconcileRequest | null>(null)
  useEffect(() => () => pendingRequest.current?.abort(), [])
  const [result, setResult] = useState<ReconcileResponse | null>(null)
  const [confirmDecisions, setConfirmDecisions] = useState<Record<string, 'same' | 'missing'>>({})
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({})
  const [editablePrices, setEditablePrices] = useState<Record<string, number>>({})
  const [grantPoints, setGrantPoints] = useState(false)
  const [grantRewards, setGrantRewards] = useState(false)

  const handlePresetChange = (value: string) => {
    setPreset(value)
    const now = new Date()
    if (value === '7d') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
      setStartDate(formatDateYmd(start))
      setEndDate(formatDateYmd(now))
    } else if (value === 'lastMonth') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const end = new Date(now.getFullYear(), now.getMonth(), 0)
      setStartDate(formatDateYmd(start))
      setEndDate(formatDateYmd(end))
    } else {
      const start = new Date(now.getFullYear(), now.getMonth(), 1)
      setStartDate(formatDateYmd(start))
      setEndDate(formatDateYmd(now))
    }
  }

  const applyResultState = (res: ReconcileResponse) => {
    setResult(res)
    setConfirmDecisions({})
    const prices: Record<string, number> = {}
    const keys: Record<string, boolean> = {}
    for (const entry of [...res.missing, ...res.needsConfirm]) {
      prices[entry.streamItem.streamKey] = entry.streamItem.price
    }
    for (const entry of res.missing) {
      keys[entry.streamItem.streamKey] = true
    }
    setEditablePrices(prices)
    setSelectedKeys(keys)
    setActiveTab(
      res.needsConfirm.length > 0 ? 'confirm' : res.missing.length > 0 ? 'missing' : 'matched',
    )
  }

  const handleRunReconcile = async () => {
    if (pendingRequest.current || syncing) return
    if (!startDate || !endDate) {
      toast.warning('请先选择对账日期范围')
      return
    }
    const startMs = new Date(`${startDate}T00:00:00+08:00`).getTime()
    const endMs = new Date(`${endDate}T23:59:59+08:00`).getTime()
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
      toast.warning('开始日期不能晚于结束日期')
      return
    }

    if (isDemoMode) {
      applyResultState(buildDemoReconcileResult())
      toast.success('已完成演示流水对账')
      return
    }

    let items: StreamItemInput[] = []
    if (rawItemsJson.trim()) {
      try {
        const parsed = JSON.parse(rawItemsJson) as unknown
        if (!Array.isArray(parsed)) throw new Error('JSON 必须是数组')
        items = parsed as StreamItemInput[]
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '流水 JSON 格式有误')
        return
      }
    }

    const controller = new AbortController()
    const { signal } = controller
    pendingRequest.current = controller
    setReconciling(true)
    setResult(null)
    setLastRequest(null)
    try {
      if (loadStream)
        items = await loadStream({ startDate, endDate, signal, onProgress: setProgress })
      signal.throwIfAborted()
      const request = {
        start: startMs,
        end: endMs,
        timeWindowSeconds: Number(timeWindowSec),
        items,
      }
      const data = await reconcile(request, signal)
      signal.throwIfAborted()
      setLastRequest(request)
      applyResultState(data)
      toast.success(
        `核对完成：缺失 ${data.missing.length} 条，待确认 ${data.needsConfirm.length} 条`,
      )
    } catch (err) {
      if (!signal.aborted) toast.error(err instanceof Error ? err.message : '对账失败')
    } finally {
      pendingRequest.current = null
      setProgress('')
      setReconciling(false)
    }
  }

  const pendingConfirmList = useMemo(
    () => (result?.needsConfirm ?? []).filter((e) => !confirmDecisions[e.streamItem.streamKey]),
    [confirmDecisions, result?.needsConfirm],
  )
  const promotedMissingList = useMemo(
    () =>
      (result?.needsConfirm ?? []).filter(
        (e) => confirmDecisions[e.streamItem.streamKey] === 'missing',
      ),
    [confirmDecisions, result?.needsConfirm],
  )
  const resolvedSameList = useMemo(
    () =>
      (result?.needsConfirm ?? []).filter(
        (e) => confirmDecisions[e.streamItem.streamKey] === 'same',
      ),
    [confirmDecisions, result?.needsConfirm],
  )
  const syncableMissingList = useMemo<Array<ReconcileEntry & { fromConfirm: boolean }>>(() => {
    const direct = (result?.missing ?? []).map((e) => ({ ...e, fromConfirm: false }))
    const promoted = promotedMissingList.map((e) => ({ ...e, fromConfirm: true }))
    return [...promoted, ...direct].toSorted((a, b) => b.streamItem.time - a.streamItem.time)
  }, [promotedMissingList, result?.missing])

  const selectedSyncEntries = useMemo(
    () => syncableMissingList.filter((e) => selectedKeys[e.streamItem.streamKey]),
    [selectedKeys, syncableMissingList],
  )

  const handleSyncSelected = async () => {
    if (selectedSyncEntries.length === 0 || reconciling || syncing) return
    setSyncing(true)
    try {
      if (isDemoMode) {
        toast.success(`演示模式：已同步 ${selectedSyncEntries.length} 条舰长事件`)
        onSynced()
        onOpenChange(false)
        return
      }
      const res = await sync({
        items: selectedSyncEntries.map((entry) => ({
          uid: entry.streamItem.uid,
          uname: entry.streamItem.uname,
          msg: entry.streamItem.msg,
          time: entry.streamItem.time,
          num: entry.streamItem.num,
          price: editablePrices[entry.streamItem.streamKey] ?? entry.streamItem.price,
        })),
        grantPoints,
        grantRewards,
      })
      const extras: string[] = []
      if (res.skippedCount > 0) extras.push(`跳过重复 ${res.skippedCount} 条`)
      if (res.guardMembersRefreshedCount > 0)
        extras.push(`更新在舰 ${res.guardMembersRefreshedCount} 人`)
      if (res.pointsGrantedCount > 0) extras.push(`补发积分 ${res.pointsGrantedCount} 笔`)
      if (res.rewardsGrantedCount > 0) extras.push(`发放权益 ${res.rewardsGrantedCount} 份`)
      toast.success(
        `已同步 ${res.insertedCount} 条舰长事件${extras.length ? `（${extras.join(' · ')}）` : ''}`,
      )
      onSynced()
      setResult(null)
      if (lastRequest) {
        const controller = new AbortController()
        pendingRequest.current = controller
        try {
          const next = await reconcile(lastRequest, controller.signal)
          controller.signal.throwIfAborted()
          applyResultState(next)
        } finally {
          pendingRequest.current = null
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '同步舰长事件失败')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && syncing) return
        if (!next) pendingRequest.current?.abort()
        onOpenChange(next)
      }}
    >
      <SheetContent className="sm:max-w-3xl w-full overflow-y-auto scrollbar-thin">
        <SheetHeader className="mb-3">
          <SheetTitle className="flex items-center gap-1.5">
            <ArrowRightLeft className="size-4 text-brand" />
            舰长事件对账与补录
          </SheetTitle>
          <SheetDescription>
            核对 B 站主播后台大航海收礼流水与站内舰长记录，支持改名人工裁定与一键同步补录。
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-3 px-4 pb-6">
          {!loadStream && (
            <Alert>
              <AlertDescription className="text-xs leading-relaxed">
                浏览器端受限于 B 站跨域与 Cookie
                隔离策略，无法直接拉取主播后台收礼流水。请使用桌面客户端（Tauri）自动拉取对账，或粘贴由桌面端导出的流水
                JSON 进行对账同步。
              </AlertDescription>
            </Alert>
          )}

          <SurfaceCard
            padding="sm"
            className="space-y-3"
          >
            <div className="flex-between flex-wrap gap-2">
              <DateRangeBar
                disabled={reconciling || syncing}
                preset={preset}
                presets={RECONCILE_PRESETS}
                startDate={startDate}
                endDate={endDate}
                onPresetChange={handlePresetChange}
                onDateRangeChange={(s, e) => {
                  setStartDate(s)
                  setEndDate(e)
                  setPreset('')
                }}
              />

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground">时间容差</span>
                <Select
                  disabled={reconciling || syncing}
                  value={timeWindowSec}
                  onValueChange={(v) => {
                    if (v) setTimeWindowSec(v)
                  }}
                >
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="60">±60 秒</SelectItem>
                    <SelectItem value="120">±2 分钟</SelectItem>
                    <SelectItem value="300">±5 分钟</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  disabled={reconciling || syncing}
                  onClick={() => void handleRunReconcile()}
                >
                  {reconciling ? <Loader2 className="animate-spin" /> : <CloudDownload />}
                  开始对账
                </Button>
                {reconciling && (
                  <Button
                    variant="outline"
                    onClick={() => pendingRequest.current?.abort()}
                  >
                    取消对账
                  </Button>
                )}
              </div>
            </div>
            {progress && (
              <p
                role="status"
                className="text-muted-foreground"
              >
                {progress}
              </p>
            )}

            {!isDemoMode && !loadStream ? (
              <FormField label="流水 JSON 数据（可选，用于浏览器端手动导入比对）">
                <Textarea
                  disabled={reconciling || syncing}
                  value={rawItemsJson}
                  onChange={(e) => setRawItemsJson(e.target.value)}
                  rows={3}
                  placeholder='[{"streamKey":"...","uid":123,"uname":"...","guardLevel":3,"msg":"舰长","time":1730000000000,"num":1,"price":138,"hamster":1380}]'
                  className="font-mono"
                />
              </FormField>
            ) : null}
          </SurfaceCard>

          {!result ? (
            <SurfaceCard padding="lg">
              <Empty description="选择日期范围并点击「开始对账」核对缺失与疑似改名记录" />
            </SurfaceCard>
          ) : (
            <SurfaceCard
              padding="sm"
              className="space-y-3"
            >
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <Badge variant="outline">
                  B 站流水{' '}
                  {result.matched.length + result.needsConfirm.length + result.missing.length} 笔
                </Badge>
                <Badge variant="outline">站内已有 {result.existingCount} 笔</Badge>
                {pendingConfirmList.length > 0 ? (
                  <Badge variant="destructive">待确认 {pendingConfirmList.length} 笔</Badge>
                ) : null}
                <Badge variant={syncableMissingList.length > 0 ? 'default' : 'secondary'}>
                  待同步缺失 {syncableMissingList.length} 笔
                </Badge>
                <Badge variant="secondary">
                  已匹配 {result.matched.length + resolvedSameList.length} 笔
                </Badge>
              </div>

              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as 'confirm' | 'missing' | 'matched')}
              >
                <TabsList className="flex-wrap">
                  <TabsTrigger value="confirm">
                    <ShieldAlert />
                    疑似改名待确认 ({pendingConfirmList.length})
                  </TabsTrigger>
                  <TabsTrigger value="missing">
                    <AlertTriangle />
                    确认缺失 / 待同步 ({syncableMissingList.length})
                  </TabsTrigger>
                  <TabsTrigger value="matched">
                    <CheckCircle2 />
                    已匹配 ({result.matched.length + resolvedSameList.length})
                  </TabsTrigger>
                </TabsList>

                <TabsContent
                  value="confirm"
                  className="pt-2 space-y-2"
                >
                  {pendingConfirmList.length === 0 ? (
                    <Empty description="没有待人工确认的改名或时间相近记录" />
                  ) : (
                    pendingConfirmList.map((entry) => (
                      <div
                        key={entry.streamItem.streamKey}
                        className="rounded-md border border-amber-500/40 bg-amber-500/5 p-2.5 space-y-2 text-xs"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 items-center">
                          <div className="rounded border border-border bg-card p-2">
                            <div className="text-[11px] text-muted-foreground mb-1">
                              B 站后台流水
                            </div>
                            <div className="font-medium flex items-center gap-1.5">
                              <span>{entry.streamItem.uname}</span>
                              <Badge
                                variant={guardBadgeVariant(entry.streamItem.msg)}
                                size="xs"
                              >
                                {entry.streamItem.msg} ×{entry.streamItem.num}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                              UID {entry.streamItem.uid} · {formatDateTime(entry.streamItem.time)} ·
                              ¥{entry.streamItem.price}
                            </div>
                          </div>

                          <div className="flex flex-col items-center gap-1 px-1">
                            <Badge
                              variant="outline"
                              size="xs"
                            >
                              {formatDiff(entry.timeDiffSeconds)}
                            </Badge>
                            <span className="text-[10px] text-muted-foreground">昵称不同</span>
                          </div>

                          {entry.matchedEvent ? (
                            <div className="rounded border border-border bg-card p-2">
                              <div className="text-[11px] text-muted-foreground mb-1">
                                站内已有事件
                              </div>
                              <div className="font-medium flex items-center gap-1.5">
                                <span>{entry.matchedEvent.uname}</span>
                                <Badge
                                  variant={guardBadgeVariant(entry.matchedEvent.msg || '舰长')}
                                  size="xs"
                                >
                                  {entry.matchedEvent.msg} ×{entry.matchedEvent.num || 1}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                {formatDateTime(entry.matchedEvent.time)} · ¥
                                {entry.matchedEvent.price}
                              </div>
                            </div>
                          ) : null}
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              setConfirmDecisions((prev) => ({
                                ...prev,
                                [entry.streamItem.streamKey]: 'same',
                              }))
                            }
                          >
                            <CheckCircle2 />
                            确认同一笔（跳过）
                          </Button>
                          <Button
                            size="xs"
                            onClick={() => {
                              setConfirmDecisions((prev) => ({
                                ...prev,
                                [entry.streamItem.streamKey]: 'missing',
                              }))
                              setSelectedKeys((prev) => ({
                                ...prev,
                                [entry.streamItem.streamKey]: true,
                              }))
                            }}
                          >
                            <UploadCloud />
                            确为漏录（加入补录）
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </TabsContent>

                <TabsContent
                  value="missing"
                  className="pt-2 space-y-3"
                >
                  {syncableMissingList.length === 0 ? (
                    <Empty description="当前没有待同步的缺失舰长记录" />
                  ) : (
                    <>
                      <div className="space-y-1.5 max-h-72 overflow-y-auto scrollbar-thin">
                        {syncableMissingList.map((entry) => (
                          <div
                            key={entry.streamItem.streamKey}
                            className="flex-between gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <Checkbox
                                checked={Boolean(selectedKeys[entry.streamItem.streamKey])}
                                onCheckedChange={(v) =>
                                  setSelectedKeys((prev) => ({
                                    ...prev,
                                    [entry.streamItem.streamKey]: Boolean(v),
                                  }))
                                }
                              />
                              <img
                                src={
                                  entry.streamItem.face || `${AVATAR_URL}${entry.streamItem.uid}`
                                }
                                alt={entry.streamItem.uname}
                                referrerPolicy="no-referrer"
                                className="size-7 rounded-full object-cover shrink-0 border border-border"
                              />
                              <div className="min-w-0">
                                <div className="font-medium truncate flex items-center gap-1.5">
                                  <span className="truncate">{entry.streamItem.uname}</span>
                                  <Badge
                                    variant={guardBadgeVariant(entry.streamItem.msg)}
                                    size="xs"
                                  >
                                    {entry.streamItem.msg} ×{entry.streamItem.num}
                                  </Badge>
                                </div>
                                <div className="text-[11px] text-muted-foreground tabular-nums">
                                  UID {entry.streamItem.uid} ·{' '}
                                  {formatDateTime(entry.streamItem.time)}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[11px] text-muted-foreground">¥</span>
                              <NumberField
                                min={0}
                                showButtons={false}
                                className="w-20"
                                value={
                                  editablePrices[entry.streamItem.streamKey] ??
                                  entry.streamItem.price
                                }
                                onValueChange={(v) => {
                                  if (v !== null) {
                                    setEditablePrices((prev) => ({
                                      ...prev,
                                      [entry.streamItem.streamKey]: v,
                                    }))
                                  }
                                }}
                              />
                              {entry.fromConfirm ? (
                                <SimpleTooltip content="撤回至待确认列表">
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => {
                                      setConfirmDecisions((prev) => {
                                        const next = { ...prev }
                                        delete next[entry.streamItem.streamKey]
                                        return next
                                      })
                                    }}
                                  >
                                    <RotateCcw />
                                  </Button>
                                </SimpleTooltip>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <SettingRow
                          title="同步补发上舰积分"
                          description="按积分设置中的舰长/提督/总督分值补发"
                        >
                          <Checkbox
                            checked={grantPoints}
                            onCheckedChange={(v) => setGrantPoints(Boolean(v))}
                          />
                        </SettingRow>
                        <SettingRow
                          title="同步触发自动发放权益"
                          description="按已启用的上舰发放规则补发商品权益"
                        >
                          <Checkbox
                            checked={grantRewards}
                            onCheckedChange={(v) => setGrantRewards(Boolean(v))}
                          />
                        </SettingRow>
                      </div>

                      <div className="flex justify-end">
                        <Button
                          disabled={selectedSyncEntries.length === 0 || syncing}
                          onClick={() => void handleSyncSelected()}
                        >
                          {syncing ? <Loader2 className="animate-spin" /> : <UploadCloud />}
                          同步所选 {selectedSyncEntries.length} 条到舰长事件列表
                        </Button>
                      </div>
                    </>
                  )}
                </TabsContent>

                <TabsContent
                  value="matched"
                  className="pt-2 space-y-1.5"
                >
                  {result.matched.length === 0 && resolvedSameList.length === 0 ? (
                    <Empty description="暂无已匹配记录" />
                  ) : (
                    <>
                      {resolvedSameList.map((entry) => (
                        <div
                          key={`same-${entry.streamItem.streamKey}`}
                          className="flex-between gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-1.5 text-xs"
                        >
                          <div>
                            <span className="font-medium">{entry.streamItem.uname}</span> ·{' '}
                            {entry.streamItem.msg} ×{entry.streamItem.num}（人工确认同一笔）
                          </div>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() =>
                              setConfirmDecisions((prev) => {
                                const next = { ...prev }
                                delete next[entry.streamItem.streamKey]
                                return next
                              })
                            }
                          >
                            <RotateCcw />
                          </Button>
                        </div>
                      ))}
                      {result.matched.map((entry) => (
                        <div
                          key={entry.streamItem.streamKey}
                          className="flex-between gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-1.5 text-xs"
                        >
                          <div>
                            <span className="font-medium">{entry.streamItem.uname}</span> ·{' '}
                            {entry.streamItem.msg} ×{entry.streamItem.num} ·{' '}
                            {formatDateTime(entry.streamItem.time)}
                          </div>
                          <Badge
                            variant="outline"
                            size="xs"
                          >
                            {matchReasonLabel(entry.matchReason)}
                          </Badge>
                        </div>
                      ))}
                    </>
                  )}
                </TabsContent>
              </Tabs>
            </SurfaceCard>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
