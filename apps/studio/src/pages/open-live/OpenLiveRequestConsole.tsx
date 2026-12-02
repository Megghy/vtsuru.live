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
  SettingRow,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  History,
  ListMusic,
  Mic,
  Pin,
  Play,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { buildObsUrl } from '../manage/_helpers'
import {
  formatShortTime,
  getFromLabel,
  getGuardLabel,
  SONG_REQUEST_FROM,
  SONG_REQUEST_STATUS,
  type LiveRequestItem,
} from '../manage/live-request/types'
import { readLocalJson, writeLocalJson } from '../manage/lottery/types'
import type { OpenLiveControllerState } from './openLiveContext'

const STORAGE_KEY_ITEMS = 'vtsuru:open-live:live-request:items'
const STORAGE_KEY_CFG = 'vtsuru:open-live:live-request:config'

interface OpenLiveRequestConfig {
  enabled: boolean
  orderPrefix: string
  queueMaxSize: number
  maxPerUser: number
  guardOnly: boolean
  minMedalLevel: number
  allowSC: boolean
  scMinPrice: number
  scIgnoreLimit: boolean
  blacklistText: string
}

const DEFAULT_CFG: OpenLiveRequestConfig = {
  enabled: true,
  orderPrefix: '点歌',
  queueMaxSize: 40,
  maxPerUser: 2,
  guardOnly: false,
  minMedalLevel: 0,
  allowSC: true,
  scMinPrice: 30,
  scIgnoreLimit: true,
  blacklistText: '',
}

export function OpenLiveRequestConsole({ controller }: { controller: OpenLiveControllerState }) {
  const { bridge, code, emitSimulatedEvent } = controller
  const roomId = bridge.roomId

  const [items, setItems] = useState<LiveRequestItem[]>(() =>
    readLocalJson<LiveRequestItem[]>(STORAGE_KEY_ITEMS, []),
  )
  const [cfg, setCfg] = useState<OpenLiveRequestConfig>(() => ({
    ...DEFAULT_CFG,
    ...readLocalJson<Partial<OpenLiveRequestConfig>>(STORAGE_KEY_CFG, {}),
  }))
  const [tab, setTab] = useState<'queue' | 'history' | 'settings'>('queue')
  const [manualOpen, setManualOpen] = useState(false)
  const [manualSong, setManualSong] = useState('')
  const [manualRequester, setManualRequester] = useState('')

  const cfgRef = useRef(cfg)
  const itemsRef = useRef(items)
  useEffect(() => {
    cfgRef.current = cfg
    writeLocalJson(STORAGE_KEY_CFG, cfg)
  }, [cfg])

  useEffect(() => {
    itemsRef.current = items
    writeLocalJson(STORAGE_KEY_ITEMS, items)
  }, [items])

  useEffect(() => {
    return bridge.onEvent((event) => {
      const c = cfgRef.current
      if (!c.enabled) return

      const isSc = event.kind === 'sc'
      if (event.kind !== 'danmaku' && !isSc) return
      if (isSc && !c.allowSC) return

      const rawMsg = (event.msg ?? '').trim()
      const prefix = c.orderPrefix.trim()
      let songName = ''
      if (prefix) {
        if (!rawMsg.startsWith(prefix)) return
        songName = rawMsg.slice(prefix.length).trim()
      } else {
        songName = rawMsg
      }
      if (!songName) return

      const blacklist = c.blacklistText
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
      if (blacklist.some((kw) => songName.toLowerCase().includes(kw))) return

      const scBypass = isSc && c.scIgnoreLimit && (event.price ?? 0) >= c.scMinPrice
      if (!scBypass) {
        if (c.guardOnly && event.guardLevel === 0) return
        if (c.minMedalLevel > 0 && (event.fansMedalLevel ?? 0) < c.minMedalLevel) return
      }

      const active = itemsRef.current.filter(
        (i) => i.status === SONG_REQUEST_STATUS.Waiting || i.status === SONG_REQUEST_STATUS.Singing,
      )
      if (c.queueMaxSize > 0 && active.length >= c.queueMaxSize) return
      if (c.maxPerUser > 0) {
        const userCount = active.filter((i) => i.user?.name === event.uname).length
        if (userCount >= c.maxPerUser) return
      }

      const newItem: LiveRequestItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        songName,
        status: SONG_REQUEST_STATUS.Waiting,
        from: isSc ? SONG_REQUEST_FROM.SC : SONG_REQUEST_FROM.Danmaku,
        price: isSc ? (event.price ?? 0) : null,
        pointRefunded: false,
        priorityLevel: isSc ? 10 : 0,
        isPinned: false,
        user: {
          name: event.uname,
          uid: event.uid,
          guard_level: event.guardLevel,
          fans_medal_level: event.fansMedalLevel,
          fans_medal_name: event.fansMedalName,
        },
        createAt: Date.now(),
      }
      setItems((prev) => [...prev, newItem])
    })
  }, [bridge])

  const singingItem = useMemo(
    () => items.find((i) => i.status === SONG_REQUEST_STATUS.Singing) ?? null,
    [items],
  )
  const waitingItems = useMemo(
    () =>
      items
        .filter((i) => i.status === SONG_REQUEST_STATUS.Waiting)
        .toSorted((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
          if (a.priorityLevel !== b.priorityLevel) return b.priorityLevel - a.priorityLevel
          return a.createAt - b.createAt
        }),
    [items],
  )
  const historyItems = useMemo(
    () =>
      items
        .filter(
          (i) => i.status === SONG_REQUEST_STATUS.Finish || i.status === SONG_REQUEST_STATUS.Cancel,
        )
        .toSorted((a, b) => (b.finishAt ?? b.createAt) - (a.finishAt ?? a.createAt)),
    [items],
  )

  const obsUrl = buildObsUrl('/obs/live-request', {
    id: roomId || undefined,
    code: code || undefined,
  })

  const startSinging = (id: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return { ...item, status: SONG_REQUEST_STATUS.Singing, startSingAt: Date.now() }
        }
        if (item.status === SONG_REQUEST_STATUS.Singing) {
          return { ...item, status: SONG_REQUEST_STATUS.Finish, finishAt: Date.now() }
        }
        return item
      }),
    )
  }

  const finishItem = (id: number, status: 2 | 3) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status, finishAt: Date.now() } : item)),
    )
  }

  const togglePin = (id: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isPinned: !item.isPinned } : item)),
    )
  }

  const handleManualAdd = () => {
    const songName = manualSong.trim()
    if (!songName) {
      toast.warning('请填写歌曲名称')
      return
    }
    const nextItem: LiveRequestItem = {
      id: Date.now(),
      songName,
      status: SONG_REQUEST_STATUS.Waiting,
      from: SONG_REQUEST_FROM.Manual,
      pointRefunded: false,
      priorityLevel: 0,
      isPinned: false,
      user: { name: manualRequester.trim() || '主播手动添加' },
      createAt: Date.now(),
    }
    setItems((prev) => [...prev, nextItem])
    setManualSong('')
    setManualRequester('')
    setManualOpen(false)
    toast.success(`已添加「${songName}」到点播队列`)
  }

  const handleSimulate = () => {
    const songs = ['群青', 'Lemon', '夜に駆ける', '红莲华', '晴天']
    const song = songs[Math.floor(Math.random() * songs.length)]!
    const prefix = cfg.orderPrefix.trim()
    emitSimulatedEvent({
      kind: 'danmaku',
      msg: prefix ? `${prefix} ${song}` : song,
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <ListMusic className="size-4 text-[var(--brand)]" />
          <h1 className="text-base font-semibold text-foreground m-0">开放平台 · 弹幕点播</h1>
          <StatusBadge tone={cfg.enabled ? 'success' : 'neutral'}>
            {cfg.enabled ? '接歌监听中' : '已暂停接歌'}
          </StatusBadge>
          <Switch
            checked={cfg.enabled}
            onCheckedChange={(v) => setCfg((c) => ({ ...c, enabled: Boolean(v) }))}
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            onClick={handleSimulate}
          >
            <Sparkles className="size-3.5 text-brand" />
            模拟点歌弹幕
          </Button>
          <Button
            variant="outline"
            onClick={() => setManualOpen(true)}
          >
            <Plus className="size-3.5" />
            手动加歌
          </Button>
          <CopyButton
            text={obsUrl}
            label="复制 OBS 链接"
            toastMessage="OBS 点播链接已复制"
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
        onValueChange={(v) => setTab(v as 'queue' | 'history' | 'settings')}
      >
        <TabsList>
          <TabsTrigger value="queue">
            <Mic className="size-3.5" />
            待播队列 ({waitingItems.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="size-3.5" />
            历史记录 ({historyItems.length})
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings2 className="size-3.5" />
            点歌规则
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="queue"
          className="pt-3 space-y-4"
        >
          {singingItem ? (
            <Card className="border-[var(--brand)]/40 bg-brand-soft/30">
              <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-semibold text-brand flex items-center gap-1.5">
                  <Mic className="size-3.5" />
                  正在演唱
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    variant="brand"
                    onClick={() => finishItem(singingItem.id, SONG_REQUEST_STATUS.Finish)}
                  >
                    <CheckCircle2 className="size-3.5" />
                    唱完下一首
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-3.5 flex-between gap-3 flex-wrap text-xs">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-foreground">
                    {singingItem.songName}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    点歌人：{singingItem.user?.name || '未知'} · {getFromLabel(singingItem)} ·{' '}
                    {formatShortTime(singingItem.createAt)}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold">
                等待列表 ({waitingItems.length})
              </CardTitle>
              <Popconfirm
                title="确认清空全部待播歌曲吗？"
                confirmText="清空"
                destructive
                onConfirm={() =>
                  setItems((prev) => prev.filter((i) => i.status !== SONG_REQUEST_STATUS.Waiting))
                }
              >
                <Button
                  variant="ghost"
                  disabled={waitingItems.length === 0}
                  className="text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  清空队列
                </Button>
              </Popconfirm>
            </CardHeader>
            <CardContent className="p-3.5">
              {waitingItems.length === 0 ? (
                <Empty
                  description={`发送「${cfg.orderPrefix || '歌名'} 歌名」即可自动入队`}
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-border/60">
                  {waitingItems.map((item, idx) => {
                    const guard = getGuardLabel(item.user?.guard_level)
                    return (
                      <div
                        key={item.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex-between gap-3 flex-wrap text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 text-center font-mono text-muted-foreground shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <strong className="text-sm font-medium text-foreground truncate">
                                {item.songName}
                              </strong>
                              {item.isPinned ? (
                                <Badge
                                  variant="brand"
                                  size="xs"
                                >
                                  置顶
                                </Badge>
                              ) : null}
                              {item.from === SONG_REQUEST_FROM.SC ? (
                                <Badge
                                  variant="warning"
                                  size="xs"
                                >
                                  SC ¥{item.price ?? 0}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
                              <span>{item.user?.name || '未知'}</span>
                              {guard ? (
                                <Badge
                                  variant="secondary"
                                  size="xs"
                                >
                                  {guard}
                                </Badge>
                              ) : null}
                              <span className="font-mono">{formatShortTime(item.createAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            variant="brand"
                            onClick={() => startSinging(item.id)}
                          >
                            <Play className="size-3.5" />
                            开唱
                          </Button>
                          <Button
                            variant={item.isPinned ? 'secondary' : 'outline'}
                            size="icon-sm"
                            aria-label="置顶"
                            onClick={() => togglePin(item.id)}
                          >
                            {item.isPinned ? (
                              <ArrowUp className="size-3.5" />
                            ) : (
                              <Pin className="size-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="移除"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => finishItem(item.id, SONG_REQUEST_STATUS.Cancel)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="history"
          className="pt-3"
        >
          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold">
                已唱 / 已取消记录 ({historyItems.length})
              </CardTitle>
              <Button
                variant="outline"
                disabled={historyItems.length === 0}
                onClick={() =>
                  setItems((prev) =>
                    prev.filter(
                      (i) =>
                        i.status === SONG_REQUEST_STATUS.Waiting ||
                        i.status === SONG_REQUEST_STATUS.Singing,
                    ),
                  )
                }
              >
                清空历史
              </Button>
            </CardHeader>
            <CardContent className="p-3.5">
              {historyItems.length === 0 ? (
                <Empty
                  description="暂无历史记录"
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-border/60 text-xs">
                  {historyItems.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-foreground truncate">{item.songName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {item.user?.name || '未知'} ·{' '}
                          {formatShortTime(item.finishAt ?? item.createAt)}
                        </div>
                      </div>
                      <StatusBadge
                        tone={item.status === SONG_REQUEST_STATUS.Finish ? 'success' : 'neutral'}
                      >
                        {item.status === SONG_REQUEST_STATUS.Finish ? '已演唱' : '已取消'}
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
                <FormField label="点歌指令前缀">
                  <Input
                    value={cfg.orderPrefix}
                    onChange={(e) => setCfg((c) => ({ ...c, orderPrefix: e.target.value }))}
                    placeholder="默认：点歌"
                  />
                </FormField>
                <FormField label="队列最大容量">
                  <NumberField
                    min={1}
                    max={200}
                    value={cfg.queueMaxSize}
                    onValueChange={(v) => setCfg((c) => ({ ...c, queueMaxSize: v ?? 40 }))}
                  />
                </FormField>
                <FormField label="单人同时待播上限">
                  <NumberField
                    min={1}
                    max={20}
                    value={cfg.maxPerUser}
                    onValueChange={(v) => setCfg((c) => ({ ...c, maxPerUser: v ?? 2 }))}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="最低粉丝牌等级 (0 不限)">
                  <NumberField
                    min={0}
                    max={40}
                    value={cfg.minMedalLevel}
                    onValueChange={(v) => setCfg((c) => ({ ...c, minMedalLevel: v ?? 0 }))}
                  />
                </FormField>
                <FormField label="SC 最低金额 (元)">
                  <NumberField
                    min={1}
                    value={cfg.scMinPrice}
                    onValueChange={(v) => setCfg((c) => ({ ...c, scMinPrice: v ?? 30 }))}
                  />
                </FormField>
              </div>

              <SettingRow title="仅限大航海点歌">
                <Checkbox
                  checked={cfg.guardOnly}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, guardOnly: Boolean(v) }))}
                />
              </SettingRow>
              <SettingRow title="允许醒目留言 (SC) 点歌">
                <Checkbox
                  checked={cfg.allowSC}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, allowSC: Boolean(v) }))}
                />
              </SettingRow>
              <SettingRow
                title="SC 无视门槛并优先排位"
                variant="none"
              >
                <Checkbox
                  checked={cfg.scIgnoreLimit}
                  onCheckedChange={(v) => setCfg((c) => ({ ...c, scIgnoreLimit: Boolean(v) }))}
                />
              </SettingRow>

              <FormField
                label="歌曲黑名单关键词"
                description="每行一个关键词，包含则自动忽略"
              >
                <Textarea
                  rows={3}
                  value={cfg.blacklistText}
                  onChange={(e) => setCfg((c) => ({ ...c, blacklistText: e.target.value }))}
                  placeholder="输入屏蔽曲目或关键词..."
                />
              </FormField>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={manualOpen}
        onOpenChange={setManualOpen}
      >
        <DialogContent className="sm:max-w-sm p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">手动添加歌曲</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="歌曲名"
              required
            >
              <Input
                value={manualSong}
                onChange={(e) => setManualSong(e.target.value)}
                placeholder="输入歌名"
              />
            </FormField>
            <FormField label="点歌人">
              <Input
                value={manualRequester}
                onChange={(e) => setManualRequester(e.target.value)}
                placeholder="选填"
              />
            </FormField>
          </div>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setManualOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleManualAdd}
            >
              加入队列
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
