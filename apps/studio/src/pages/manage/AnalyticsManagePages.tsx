import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  NumberField,
  PageHeader,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  StatMetric,
  StatusBadge,
  SurfaceCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from '@vtsuru/ui'
import { Activity, Check, Eye, Plus, Radio, Ship, TrendingUp, Users } from 'lucide-react'
import { useState } from 'react'

interface DailyFanPoint {
  date: string
  fans: number
  delta: number
  guards: number
}

const FAN_HISTORY: DailyFanPoint[] = [
  { date: '11-26', fans: 24120, delta: 84, guards: 132 },
  { date: '11-27', fans: 24235, delta: 115, guards: 135 },
  { date: '11-28', fans: 24310, delta: 75, guards: 136 },
  { date: '11-29', fans: 24540, delta: 230, guards: 141 },
  { date: '11-30', fans: 24690, delta: 150, guards: 144 },
  { date: '12-01', fans: 24860, delta: 170, guards: 147 },
  { date: '12-02', fans: 25040, delta: 180, guards: 151 },
]

export function HistoryManagePage() {
  const [range, setRange] = useState('7d')
  const latest = FAN_HISTORY[FAN_HISTORY.length - 1]
  const totalDelta = FAN_HISTORY.reduce((sum, item) => sum + item.delta, 0)
  const maxDelta = Math.max(...FAN_HISTORY.map((d) => d.delta), 1)

  return (
    <div className="space-y-5">
      <PageHeader
        title="粉丝与历史趋势"
        description="追踪关注数、日净增粉丝与大航海成员数量变化。"
        actions={
          <Select
            value={range}
            onValueChange={(v) => {
              if (v) setRange(v)
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">近 7 天</SelectItem>
              <SelectItem value="30d">近 30 天</SelectItem>
              <SelectItem value="90d">近 90 天</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="当前粉丝总数"
          value={(latest?.fans ?? 0).toLocaleString()}
          icon={<Users className="size-3.5" />}
        />
        <StatMetric
          label="周期净增粉丝"
          value={`+${totalDelta.toLocaleString()}`}
          icon={<TrendingUp className="size-3.5 text-emerald-500" />}
        />
        <StatMetric
          label="当前大航海"
          value={latest?.guards ?? 0}
          icon={<Ship className="size-3.5" />}
        />
        <StatMetric
          label="日均净增"
          value={Math.round(totalDelta / FAN_HISTORY.length)}
          icon={<Activity className="size-3.5" />}
        />
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <h2 className="text-sm font-semibold">每日净增分布</h2>
        <div className="space-y-2.5">
          {FAN_HISTORY.map((row) => (
            <div
              key={row.date}
              className="grid grid-cols-[64px_minmax(0,1fr)_90px_80px] items-center gap-3 text-xs"
            >
              <span className="font-mono text-muted-foreground">{row.date}</span>
              <Progress value={Math.round((row.delta / maxDelta) * 100)} />
              <span className="tabular-nums text-emerald-600 dark:text-emerald-400 text-right">
                +{row.delta} 粉
              </span>
              <span className="tabular-nums text-muted-foreground text-right">{row.guards} 舰</span>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  )
}

interface LiveRecord {
  id: number
  title: string
  startedAt: string
  durationMin: number
  danmakuCount: number
  peakOnline: number
  revenueYuan: number
  newGuards: number
}

const LIVE_RECORDS: LiveRecord[] = [
  {
    id: 901,
    title: '【歌回】晚间弹幕点播与 SC 专场',
    startedAt: '2026-12-01 20:00',
    durationMin: 165,
    danmakuCount: 8420,
    peakOnline: 1840,
    revenueYuan: 2180,
    newGuards: 6,
  },
  {
    id: 902,
    title: '【棉花糖】周中杂谈与日程确认',
    startedAt: '2026-11-29 20:30',
    durationMin: 120,
    danmakuCount: 5190,
    peakOnline: 1290,
    revenueYuan: 940,
    newGuards: 2,
  },
  {
    id: 903,
    title: '【水友赛】弹幕排队 4 人车队',
    startedAt: '2026-11-27 21:00',
    durationMin: 195,
    danmakuCount: 11240,
    peakOnline: 2410,
    revenueYuan: 3120,
    newGuards: 9,
  },
]

export function LiveRecordsManagePage() {
  const [selectedRecord, setSelectedRecord] = useState<LiveRecord | null>(null)

  return (
    <div className="space-y-5">
      <PageHeader
        title="直播场次记录"
        description="按场次回顾开播时长、弹幕互动量、人气峰值与营收统计。"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="近 30 天开播场次"
          value={LIVE_RECORDS.length}
          icon={<Radio className="size-3.5" />}
        />
        <StatMetric
          label="累计开播时长"
          value={`${Math.round(LIVE_RECORDS.reduce((s, r) => s + r.durationMin, 0) / 60)} 小时`}
        />
        <StatMetric
          label="累计弹幕条数"
          value={LIVE_RECORDS.reduce((s, r) => s + r.danmakuCount, 0).toLocaleString()}
        />
        <StatMetric
          label="最高在线峰值"
          value={Math.max(...LIVE_RECORDS.map((r) => r.peakOnline)).toLocaleString()}
        />
      </div>

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>场次标题</TableHead>
              <TableHead>开播时间</TableHead>
              <TableHead>时长</TableHead>
              <TableHead>弹幕数</TableHead>
              <TableHead>峰值在线</TableHead>
              <TableHead>新增上舰</TableHead>
              <TableHead className="text-right">详情</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {LIVE_RECORDS.map((rec) => (
              <TableRow key={rec.id}>
                <TableCell className="font-medium">{rec.title}</TableCell>
                <TableCell className="text-muted-foreground font-mono">{rec.startedAt}</TableCell>
                <TableCell className="tabular-nums">{rec.durationMin} 分钟</TableCell>
                <TableCell className="tabular-nums">{rec.danmakuCount.toLocaleString()}</TableCell>
                <TableCell className="tabular-nums">{rec.peakOnline.toLocaleString()}</TableCell>
                <TableCell className="tabular-nums">{rec.newGuards} 人</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    onClick={() => setSelectedRecord(rec)}
                  >
                    <Eye className="size-3.5" />
                    查看详情
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>

      <Sheet
        open={selectedRecord !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRecord(null)
        }}
      >
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{selectedRecord?.title ?? '场次详情'}</SheetTitle>
            <SheetDescription>{selectedRecord?.startedAt}</SheetDescription>
          </SheetHeader>
          {selectedRecord ? (
            <div className="px-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <StatMetric
                  label="开播时长"
                  value={`${selectedRecord.durationMin} 分钟`}
                />
                <StatMetric
                  label="弹幕总数"
                  value={selectedRecord.danmakuCount.toLocaleString()}
                />
                <StatMetric
                  label="在线峰值"
                  value={selectedRecord.peakOnline.toLocaleString()}
                />
                <StatMetric
                  label="本场营收参考"
                  value={`¥${selectedRecord.revenueYuan.toLocaleString()}`}
                />
              </div>
              <SurfaceCard
                variant="muted"
                padding="md"
                className="text-xs text-muted-foreground space-y-1.5"
              >
                <div className="font-medium text-foreground">互动构成摘要</div>
                <div>新增大航海：{selectedRecord.newGuards} 位</div>
                <div>
                  每分钟平均弹幕：
                  {Math.round(selectedRecord.danmakuCount / selectedRecord.durationMin)} 条/分
                </div>
              </SurfaceCard>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}

export function LiveAnalyzeManagePage() {
  const segments = [
    { label: '弹幕互动活跃率', value: 78 },
    { label: '粉丝牌观众占比', value: 64 },
    { label: '歌回场次留存率', value: 82 },
    { label: '大航海续费率', value: 71 },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="直播数据概览"
        description="汇总近 30 天互动结构、观众留存与营收渠道分布。"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="活跃发言观众"
          value="3,840"
          hint="较上周期 +12%"
        />
        <StatMetric
          label="平均单场时长"
          value="2.6 小时"
        />
        <StatMetric
          label="平均单场弹幕"
          value="8,283"
        />
        <StatMetric
          label="SC 与礼物占比"
          value="62% / 38%"
        />
      </div>

      <SurfaceCard
        padding="lg"
        className="space-y-4"
      >
        <h2 className="text-sm font-semibold">核心互动指标构成</h2>
        <div className="space-y-3.5">
          {segments.map((seg) => (
            <div
              key={seg.label}
              className="space-y-1.5"
            >
              <div className="flex-between text-xs">
                <span className="text-foreground font-medium">{seg.label}</span>
                <span className="tabular-nums text-muted-foreground">{seg.value}%</span>
              </div>
              <Progress value={seg.value} />
            </div>
          ))}
        </div>
      </SurfaceCard>
    </div>
  )
}

interface GuardScEvent {
  id: number
  type: '舰长' | '提督' | '总督' | 'SC'
  userName: string
  uid: string
  amount: number
  message: string
  verified: boolean
  occurredAt: string
}

const INITIAL_EVENTS: GuardScEvent[] = [
  {
    id: 1,
    type: '舰长',
    userName: '星尘旅人',
    uid: '100101',
    amount: 138,
    message: '续费 1 个月舰长',
    verified: true,
    occurredAt: '今天 20:10',
  },
  {
    id: 2,
    type: 'SC',
    userName: '白雾',
    uid: '100202',
    amount: 50,
    message: '点歌 群青，谢谢主播',
    verified: true,
    occurredAt: '今天 20:14',
  },
  {
    id: 3,
    type: '提督',
    userName: '深夜听众',
    uid: '100505',
    amount: 1998,
    message: '周年庆快乐',
    verified: false,
    occurredAt: '昨天 21:40',
  },
]

export function GuardScEventManagePage() {
  const [events, setEvents] = useState<GuardScEvent[]>(INITIAL_EVENTS)
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState({
    type: '舰长' as GuardScEvent['type'],
    userName: '',
    uid: '',
    amount: 138,
    message: '',
  })

  const handleAddEvent = () => {
    if (!form.userName.trim()) {
      toast.warning('请填写用户昵称')
      return
    }
    setEvents((prev) => [
      {
        id: Date.now(),
        type: form.type,
        userName: form.userName.trim(),
        uid: form.uid.trim() || 'manual',
        amount: Math.max(1, form.amount),
        message: form.message.trim() || '手动补录流水',
        verified: true,
        occurredAt: '刚刚',
      },
      ...prev,
    ])
    setAddOpen(false)
    toast.success('已补录舰长/SC 流水记录')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="舰长与 SC 流水"
        description="核对大航海开通、续费及醒目留言记录，支持遗漏流水手动补录。"
        actions={
          <Button
            variant="brand"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="size-3.5" />
            手动补录流水
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatMetric
          label="记录总数"
          value={events.length}
          icon={<Ship className="size-3.5" />}
        />
        <StatMetric
          label="累计金额"
          value={`¥${events.reduce((s, e) => s + e.amount, 0).toLocaleString()}`}
        />
        <StatMetric
          label="已核对"
          value={events.filter((e) => e.verified).length}
        />
        <StatMetric
          label="待核对"
          value={events.filter((e) => !e.verified).length}
        />
      </div>

      <SurfaceCard padding="md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>类型</TableHead>
              <TableHead>观众</TableHead>
              <TableHead>金额</TableHead>
              <TableHead>留言 / 备注</TableHead>
              <TableHead>核对状态</TableHead>
              <TableHead>时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((ev) => (
              <TableRow key={ev.id}>
                <TableCell>
                  <Badge variant={ev.type === 'SC' ? 'outline' : 'secondary'}>{ev.type}</Badge>
                </TableCell>
                <TableCell className="font-medium">
                  {ev.userName}{' '}
                  <span className="font-mono text-muted-foreground text-[11px]">({ev.uid})</span>
                </TableCell>
                <TableCell className="tabular-nums font-medium">¥{ev.amount}</TableCell>
                <TableCell className="text-muted-foreground max-w-56 truncate">
                  {ev.message}
                </TableCell>
                <TableCell>
                  <StatusBadge tone={ev.verified ? 'success' : 'warning'}>
                    {ev.verified ? '已核对' : '待核对'}
                  </StatusBadge>
                </TableCell>
                <TableCell className="text-muted-foreground">{ev.occurredAt}</TableCell>
                <TableCell className="text-right">
                  {!ev.verified ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEvents((prev) =>
                          prev.map((item) =>
                            item.id === ev.id ? { ...item, verified: true } : item,
                          ),
                        )
                        toast.success('已标记核对完成')
                      }}
                    >
                      <Check className="size-3.5" />
                      确认核对
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">已确认</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SurfaceCard>

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>手动补录流水</DialogTitle>
            <DialogDescription>用于补录断网期间遗漏的大航海或 SC 记录。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="事件类型">
                <Select
                  value={form.type}
                  onValueChange={(v) => {
                    if (v) setForm((f) => ({ ...f, type: v as GuardScEvent['type'] }))
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="舰长">舰长</SelectItem>
                    <SelectItem value="提督">提督</SelectItem>
                    <SelectItem value="总督">总督</SelectItem>
                    <SelectItem value="SC">醒目留言 SC</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="金额（元）">
                <NumberField
                  min={1}
                  max={50000}
                  value={form.amount}
                  onValueChange={(v) => {
                    if (v !== null) setForm((f) => ({ ...f, amount: v }))
                  }}
                />
              </FormField>
            </div>
            <FormField
              label="观众昵称"
              required
            >
              <Input
                value={form.userName}
                onChange={(e) => setForm((f) => ({ ...f, userName: e.target.value }))}
              />
            </FormField>
            <FormField label="B 站 UID（选填）">
              <Input
                value={form.uid}
                onChange={(e) => setForm((f) => ({ ...f, uid: e.target.value }))}
              />
            </FormField>
            <FormField label="留言内容">
              <Input
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleAddEvent}
            >
              保存补录
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
