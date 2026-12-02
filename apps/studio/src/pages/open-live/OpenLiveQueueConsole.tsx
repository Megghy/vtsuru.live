import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  CopyButton,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Empty,
  FormField,
  Input,
  NumberField,
  Popconfirm,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  ExternalLink,
  History,
  ListOrdered,
  Play,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { buildObsUrl } from '../manage/_helpers'
import { readLocalJson, writeLocalJson } from '../manage/lottery/types'
import { formatQueueShortTime, getGuardLabel } from '../manage/queue/types'
import type { OpenLiveControllerState } from './openLiveContext'

const STORAGE_KEY_QUEUE = 'vtsuru:open-live:queue:items'
const STORAGE_KEY_QUEUE_CFG = 'vtsuru:open-live:queue:config'

type LocalQueueStatus = 'waiting' | 'active' | 'completed' | 'cancelled'

interface OpenLiveQueueMember {
  id: number
  uname: string
  uid: number
  guardLevel: number
  fansMedalLevel: number
  fansMedalName: string
  note: string
  status: LocalQueueStatus
  joinedAt: number
  finishedAt?: number
}

interface OpenLiveQueueConfig {
  enabled: boolean
  keyword: string
  leaveKeyword: string
  teamSize: 1 | 2 | 3 | 4 | 5
  maxQueueSize: number
  guardOnly: boolean
  minMedalLevel: number
  allowGift: boolean
  minGiftPrice: number
  isReverse: boolean
}

const DEFAULT_QUEUE_CFG: OpenLiveQueueConfig = {
  enabled: true,
  keyword: '排队',
  leaveKeyword: '取消排队',
  teamSize: 1,
  maxQueueSize: 50,
  guardOnly: false,
  minMedalLevel: 0,
  allowGift: false,
  minGiftPrice: 1,
  isReverse: false,
}

export function OpenLiveQueueConsole({ controller }: { controller: OpenLiveControllerState }) {
  const { bridge, code, emitSimulatedEvent } = controller
  const roomId = bridge.roomId

  const [items, setItems] = useState<OpenLiveQueueMember[]>(() =>
    readLocalJson<OpenLiveQueueMember[]>(STORAGE_KEY_QUEUE, []),
  )
  const [cfg, setCfg] = useState<OpenLiveQueueConfig>(() => ({
    ...DEFAULT_QUEUE_CFG,
    ...readLocalJson<Partial<OpenLiveQueueConfig>>(STORAGE_KEY_QUEUE_CFG, {}),
  }))
  const [tab, setTab] = useState<'queue' | 'completed' | 'settings'>('queue')
  const [addOpen, setAddOpen] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualNote, setManualNote] = useState('')

  const cfgRef = useRef(cfg)
  const itemsRef = useRef(items)
  useEffect(() => {
    cfgRef.current = cfg
    writeLocalJson(STORAGE_KEY_QUEUE_CFG, cfg)
  }, [cfg])

  useEffect(() => {
    itemsRef.current = items
    writeLocalJson(STORAGE_KEY_QUEUE, items)
  }, [items])

  useEffect(() => {
    return bridge.onEvent((event) => {
      const c = cfgRef.current
      if (!c.enabled) return

      if (event.kind === 'danmaku') {
        const msg = (event.msg ?? '').trim()
        if (!msg) return
        if (c.leaveKeyword.trim() && msg === c.leaveKeyword.trim()) {
          setItems((prev) =>
            prev.map((m) =>
              m.uname === event.uname && m.status === 'waiting'
                ? { ...m, status: 'cancelled', finishedAt: Date.now() }
                : m,
            ),
          )
          return
        }
        const kw = c.keyword.trim()
        if (kw && !msg.startsWith(kw)) return
        if (c.guardOnly && event.guardLevel === 0) return
        if (c.minMedalLevel > 0 && (event.fansMedalLevel ?? 0) < c.minMedalLevel) return

        const activeOrWaiting = itemsRef.current.filter(
          (m) => m.status === 'waiting' || m.status === 'active',
        )
        if (activeOrWaiting.some((m) => m.uname === event.uname)) return
        if (c.maxQueueSize > 0 && activeOrWaiting.length >= c.maxQueueSize) return

        const note = kw ? msg.slice(kw.length).trim() : msg
        setItems((prev) => [
          ...prev,
          {
            id: Date.now() + Math.floor(Math.random() * 1000),
            uname: event.uname,
            uid: event.uid,
            guardLevel: event.guardLevel,
            fansMedalLevel: event.fansMedalLevel ?? 0,
            fansMedalName: event.fansMedalName ?? '',
            note,
            status: 'waiting',
            joinedAt: Date.now(),
          },
        ])
      } else if (event.kind === 'gift' && c.allowGift) {
        if ((event.price ?? 0) < c.minGiftPrice) return
        const activeOrWaiting = itemsRef.current.filter(
          (m) => m.status === 'waiting' || m.status === 'active',
        )
        if (activeOrWaiting.some((m) => m.uname === event.uname)) return
        setItems((prev) => [
          ...prev,
          {
            id: Date.now() + Math.floor(Math.random() * 1000),
            uname: event.uname,
            uid: event.uid,
            guardLevel: event.guardLevel,
            fansMedalLevel: event.fansMedalLevel ?? 0,
            fansMedalName: event.fansMedalName ?? '',
            note: `礼物 ${event.giftName ?? ''} x${event.num ?? 1}`,
            status: 'waiting',
            joinedAt: Date.now(),
          },
        ])
      }
    })
  }, [bridge])

  const activeList = useMemo(() => items.filter((m) => m.status === 'active'), [items])
  const waitingList = useMemo(() => {
    const list = items.filter((m) => m.status === 'waiting')
    return cfg.isReverse
      ? [...list].toSorted((a, b) => b.joinedAt - a.joinedAt)
      : [...list].toSorted((a, b) => a.joinedAt - b.joinedAt)
  }, [cfg.isReverse, items])
  const completedList = useMemo(
    () =>
      items
        .filter((m) => m.status === 'completed' || m.status === 'cancelled')
        .toSorted((a, b) => (b.finishedAt ?? b.joinedAt) - (a.finishedAt ?? a.joinedAt)),
    [items],
  )

  const groupedWaiting = useMemo(() => {
    const groups: OpenLiveQueueMember[][] = []
    for (let i = 0; i < waitingList.length; i += cfg.teamSize) {
      groups.push(waitingList.slice(i, i + cfg.teamSize))
    }
    return groups
  }, [cfg.teamSize, waitingList])

  const obsUrl = buildObsUrl('/obs/queue', {
    id: roomId || undefined,
    code: code || undefined,
    style: 'glass',
  })

  const promoteNextGroup = () => {
    const nextGroup = groupedWaiting[0]
    if (!nextGroup || nextGroup.length === 0) {
      toast.warning('当前没有等待中的观众')
      return
    }
    const nextIds = new Set(nextGroup.map((m) => m.id))
    const now = Date.now()
    setItems((prev) =>
      prev.map((m) => {
        if (m.status === 'active') return { ...m, status: 'completed', finishedAt: now }
        if (nextIds.has(m.id)) return { ...m, status: 'active' }
        return m
      }),
    )
    toast.success(`已拉取下一车队（${nextGroup.length} 人）上场`)
  }

  const handleManualAdd = () => {
    const name = manualName.trim()
    if (!name) {
      toast.warning('请填写观众名称')
      return
    }
    setItems((prev) => [
      ...prev,
      {
        id: Date.now(),
        uname: name,
        uid: Math.floor(100000 + Math.random() * 899999),
        guardLevel: 0,
        fansMedalLevel: 0,
        fansMedalName: '',
        note: manualNote.trim(),
        status: 'waiting',
        joinedAt: Date.now(),
      },
    ])
    setManualName('')
    setManualNote('')
    setAddOpen(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <ListOrdered className="size-4 text-[var(--brand)]" />
          <h1 className="text-base font-semibold text-foreground m-0">开放平台 · 弹幕排队</h1>
          <StatusBadge tone={cfg.enabled ? 'success' : 'neutral'}>
            {cfg.enabled ? `接收排队 (${cfg.teamSize}人/车)` : '已暂停排队'}
          </StatusBadge>
          <Switch
            checked={cfg.enabled}
            onCheckedChange={(v) => setCfg((c) => ({ ...c, enabled: Boolean(v) }))}
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="brand"
            disabled={waitingList.length === 0}
            onClick={promoteNextGroup}
          >
            <Play className="size-3.5" />
            下一组上场 ({Math.min(cfg.teamSize, waitingList.length)} 人)
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              emitSimulatedEvent({
                kind: 'danmaku',
                msg: `${cfg.keyword || '排队'} 我玩辅助位`,
              })
            }
          >
            <Sparkles className="size-3.5 text-brand" />
            模拟排队
          </Button>
          <Button
            variant="outline"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="size-3.5" />
            手动入队
          </Button>
          <CopyButton
            text={obsUrl}
            label="复制 OBS 链接"
            toastMessage="OBS 排队链接已复制"
          />
          <Button
            variant="outline"
            onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="size-3.5" />
            预览
          </Button>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'queue' | 'completed' | 'settings')}
      >
        <TabsList>
          <TabsTrigger value="queue">
            <Users className="size-3.5" />
            当前队列 ({waitingList.length + activeList.length})
          </TabsTrigger>
          <TabsTrigger value="completed">
            <History className="size-3.5" />
            已完成 / 取消 ({completedList.length})
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 className="size-3.5" />
            排队规则
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="pt-3 space-y-4"
        >
          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold">
                当前车队 / 正在进行 ({activeList.length})
              </CardTitle>
              <Button
                variant="outline"
                disabled={activeList.length === 0}
                onClick={() =>
                  setItems((prev) =>
                    prev.map((m) =>
                      m.status === 'active'
                        ? { ...m, status: 'completed', finishedAt: Date.now() }
                        : m,
                    ),
                  )
                }
              >
                <CheckCircle2 className="size-3.5" />
                全部完成
              </Button>
            </CardHeader>
            <CardContent className="p-3.5">
              {activeList.length === 0 ? (
                <Empty
                  description="暂无正在进行中的成员，点击「下一组上场」拉取队列"
                  className="py-5"
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activeList.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-foreground">{m.uname}</div>
                        {m.note ? (
                          <div className="text-[11px] text-muted-foreground">{m.note}</div>
                        ) : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="完成"
                        onClick={() =>
                          setItems((prev) =>
                            prev.map((x) =>
                              x.id === m.id
                                ? { ...x, status: 'completed', finishedAt: Date.now() }
                                : x,
                            ),
                          )
                        }
                      >
                        <CheckCircle2 className="size-3.5 text-emerald-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold">
                等待车队（{groupedWaiting.length} 组 · 共 {waitingList.length} 人）
              </CardTitle>
              <Popconfirm
                title="确认清空所有等待中的观众吗？"
                confirmText="清空"
                destructive
                onConfirm={() => setItems((prev) => prev.filter((m) => m.status !== 'waiting'))}
              >
                <Button
                  variant="ghost"
                  disabled={waitingList.length === 0}
                  className="text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  清空等待
                </Button>
              </Popconfirm>
            </CardHeader>
            <CardContent className="p-3.5">
              {groupedWaiting.length === 0 ? (
                <Empty
                  description={`发送「${cfg.keyword || '排队'}」即可自动加入等待队列`}
                  className="py-8"
                />
              ) : (
                <div className="space-y-3">
                  {groupedWaiting.map((group, gIdx) => (
                    <div
                      key={group.map((m) => m.id).join('-')}
                      className="rounded-lg border border-border/70 p-3 space-y-2 bg-muted/15"
                    >
                      <div className="flex-between text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          第 {gIdx + 1} 组 ({group.length}/{cfg.teamSize})
                        </span>
                        <span className="font-mono">
                          {formatQueueShortTime(group[0]?.joinedAt)}
                        </span>
                      </div>
                      <div className="divide-y divide-border/50">
                        {group.map((m) => {
                          const guard = getGuardLabel(m.guardLevel)
                          return (
                            <div
                              key={m.id}
                              className="py-1.5 first:pt-0 last:pb-0 flex-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-foreground truncate">
                                  {m.uname}
                                </span>
                                {guard ? (
                                  <Badge
                                    variant="brand"
                                    size="xs"
                                  >
                                    {guard}
                                  </Badge>
                                ) : null}
                                {m.fansMedalLevel > 0 ? (
                                  <Badge
                                    variant="outline"
                                    size="xs"
                                  >
                                    {m.fansMedalName || '牌子'} {m.fansMedalLevel}
                                  </Badge>
                                ) : null}
                                {m.note ? (
                                  <span className="text-[11px] text-muted-foreground truncate">
                                    · {m.note}
                                  </span>
                                ) : null}
                              </div>
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="移出队列"
                                onClick={() =>
                                  setItems((prev) =>
                                    prev.map((x) =>
                                      x.id === m.id
                                        ? { ...x, status: 'cancelled', finishedAt: Date.now() }
                                        : x,
                                    ),
                                  )
                                }
                              >
                                <Trash2 className="size-3 text-destructive" />
                              </Button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="completed"
          className="pt-3"
        >
          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold">
                已完成 / 取消 ({completedList.length})
              </CardTitle>
              <Button
                variant="outline"
                disabled={completedList.length === 0}
                onClick={() =>
                  setItems((prev) =>
                    prev.filter((m) => m.status === 'waiting' || m.status === 'active'),
                  )
                }
              >
                清空记录
              </Button>
            </CardHeader>
            <CardContent className="p-3.5">
              {completedList.length === 0 ? (
                <Empty
                  description="暂无历史记录"
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-border/60 text-xs">
                  {completedList.map((m) => (
                    <div
                      key={m.id}
                      className="py-2 first:pt-0 last:pb-0 flex-between gap-2"
                    >
                      <div>
                        <span className="font-medium text-foreground">{m.uname}</span>
                        {m.note ? (
                          <span className="text-muted-foreground ml-2">{m.note}</span>
                        ) : null}
                      </div>
                      <StatusBadge tone={m.status === 'completed' ? 'success' : 'neutral'}>
                        {m.status === 'completed' ? '已完成' : '已取消'}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="settings"
          className="pt-3"
        >
          <Card>
            <CardContent className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <FormField label="排队关键词">
                  <Input
                    value={cfg.keyword}
                    onChange={(e) => setCfg((c) => ({ ...c, keyword: e.target.value }))}
                  />
                </FormField>
                <FormField label="退队关键词">
                  <Input
                    value={cfg.leaveKeyword}
                    onChange={(e) => setCfg((c) => ({ ...c, leaveKeyword: e.target.value }))}
                  />
                </FormField>
                <FormField label="每车组队人数 (1~5)">
                  <Select
                    value={String(cfg.teamSize)}
                    onValueChange={(v) => {
                      const n = Number(v)
                      if (n >= 1 && n <= 5) {
                        setCfg((c) => ({ ...c, teamSize: n as 1 | 2 | 3 | 4 | 5 }))
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 人 (单排)</SelectItem>
                      <SelectItem value="2">2 人车队</SelectItem>
                      <SelectItem value="3">3 人车队</SelectItem>
                      <SelectItem value="4">4 人车队</SelectItem>
                      <SelectItem value="5">5 人满编车</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="队列容量上限">
                  <NumberField
                    min={1}
                    max={500}
                    value={cfg.maxQueueSize}
                    onValueChange={(v) => setCfg((c) => ({ ...c, maxQueueSize: v ?? 50 }))}
                  />
                </FormField>
                <FormField label="最低粉丝牌等级 (0 不限)">
                  <NumberField
                    min={0}
                    max={40}
                    value={cfg.minMedalLevel}
                    onValueChange={(v) => setCfg((c) => ({ ...c, minMedalLevel: v ?? 0 }))}
                  />
                </FormField>
              </div>

              <SettingRow title="仅限大航海加入">
                <Checkbox
                  checked={cfg.guardOnly}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, guardOnly: Boolean(v) }))}
                />
              </SettingRow>
              <SettingRow title="允许送礼自动入队">
                <Checkbox
                  checked={cfg.allowGift}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, allowGift: Boolean(v) }))}
                />
              </SettingRow>
              <SettingRow
                title="倒序展示等待队列"
                variant="none"
              >
                <Checkbox
                  checked={cfg.isReverse}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, isReverse: Boolean(v) }))}
                />
              </SettingRow>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
      >
        <DialogContent className="sm:max-w-sm p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">手动添加排队成员</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="观众名称"
              required
            >
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="输入昵称"
              />
            </FormField>
            <FormField label="备注">
              <Input
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="位置 / 游戏 ID（选填）"
              />
            </FormField>
          </div>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setAddOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleManualAdd}
            >
              加入
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
