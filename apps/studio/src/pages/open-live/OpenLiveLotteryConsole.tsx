import type { LiveLotteryUserInfo } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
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
  toast,
} from '@vtsuru/ui'
import {
  ExternalLink,
  Gift,
  History,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { buildObsUrl } from '../manage/_helpers'
import {
  DEFAULT_LIVE_LOTTERY_OPTION,
  formatLotteryAvatar,
  getLiveLotteryUserKey,
  getSecureRandomInt,
  isLiveUserValid,
  readLocalJson,
  STORAGE_KEY_LIVE_HISTORY,
  STORAGE_KEY_LIVE_OPTION,
  writeLocalJson,
  type LiveLotteryHistoryItem,
  type LiveLotteryOption,
} from '../manage/lottery/types'
import type { OpenLiveControllerState } from './openLiveContext'

export function OpenLiveLotteryConsole({ controller }: { controller: OpenLiveControllerState }) {
  const { bridge, code, emitSimulatedEvent } = controller
  const roomId = bridge.roomId

  const [option, setOption] = useState<LiveLotteryOption>(() => ({
    ...DEFAULT_LIVE_LOTTERY_OPTION,
    ...readLocalJson<Partial<LiveLotteryOption>>(STORAGE_KEY_LIVE_OPTION, {}),
  }))
  const [history, setHistory] = useState<LiveLotteryHistoryItem[]>(() =>
    readLocalJson<LiveLotteryHistoryItem[]>(STORAGE_KEY_LIVE_HISTORY, []),
  )
  const [users, setUsers] = useState<LiveLotteryUserInfo[]>([])
  const [winners, setWinners] = useState<LiveLotteryUserInfo[]>([])
  const [isCapturing, setIsCapturing] = useState(true)
  const [isDrawing, setIsDrawing] = useState(false)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualMedalLevel, setManualMedalLevel] = useState(0)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [obsOpen, setObsOpen] = useState(false)
  const [obsStyle, setObsStyle] = useState<'slate' | 'transparent' | 'champagne' | 'classic'>(
    'slate',
  )
  const [obsMode, setObsMode] = useState<'card' | 'banner' | 'compact' | 'grid'>('card')

  const usersRef = useRef(users)
  useEffect(() => {
    usersRef.current = users
  }, [users])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_LIVE_OPTION, option)
  }, [option])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_LIVE_HISTORY, history)
  }, [history])

  useEffect(() => {
    return bridge.onEvent((event) => {
      if (!isCapturing) return
      if (option.type === 'danmaku' && event.kind !== 'danmaku') return
      if (option.type === 'gift' && event.kind !== 'gift') return

      const candidate: LiveLotteryUserInfo = {
        uId: event.uid,
        openId: event.openId ?? '',
        name: event.uname,
        avatar: event.uface ?? '',
        fans_medal_level: event.fansMedalLevel ?? 0,
        fans_medal_name: event.fansMedalName ?? '',
        fans_medal_wearing_status: Boolean(event.fansMedalWearing),
        guard_level: event.guardLevel ?? 0,
      }
      const key = getLiveLotteryUserKey(candidate)
      if (!key) return
      if (usersRef.current.some((u) => getLiveLotteryUserKey(u) === key)) return
      if (!isLiveUserValid(candidate, event, option)) return

      setUsers((prev) => {
        if (prev.some((u) => getLiveLotteryUserKey(u) === key)) return prev
        return [...prev, candidate]
      })
    })
  }, [bridge, isCapturing, option])

  const obsUrl = buildObsUrl('/obs/live-lottery', {
    code: code || undefined,
    uid: roomId || undefined,
    id: roomId || undefined,
    style: obsStyle !== 'slate' ? obsStyle : undefined,
    mode: obsMode !== 'card' ? obsMode : undefined,
  })

  const handleDraw = async () => {
    if (isDrawing) return
    if (users.length === 0) {
      toast.warning('当前抽奖池为空，请先收集弹幕或模拟添加观众')
      return
    }
    setIsDrawing(true)
    setWinners([])
    try {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, Math.min(1200, Math.max(250, option.animationSpeed)))
      })
      const pool = [...users]
      const count = Math.min(pool.length, Math.max(1, option.resultCount))
      const picked: LiveLotteryUserInfo[] = []
      for (let i = 0; i < count; i += 1) {
        const idx = getSecureRandomInt(pool.length)
        const chosen = pool.splice(idx, 1)[0]
        if (chosen) picked.push(chosen)
      }
      setWinners(picked)
      setHistory((prev) => [{ users: picked, time: Date.now() }, ...prev].slice(0, 50))
      toast.success(`已抽出 ${picked.length} 位中奖观众`)
    } finally {
      setIsDrawing(false)
    }
  }

  const handleSimulateEntry = () => {
    if (option.type === 'gift') {
      emitSimulatedEvent({
        kind: 'gift',
        giftName: option.giftName || '小花花',
        price: Math.max(option.giftMinPrice || 1, 5),
        num: 1,
      })
    } else {
      emitSimulatedEvent({
        kind: 'danmaku',
        msg: option.danmakuKeyword || '参与抽奖！',
      })
    }
  }

  const handleAddManual = () => {
    const name = manualName.trim()
    if (!name) {
      toast.warning('请填写观众名称')
      return
    }
    const candidate: LiveLotteryUserInfo = {
      uId: Math.floor(100000 + Math.random() * 899999),
      openId: `manual-${Date.now()}`,
      name,
      avatar: '',
      fans_medal_level: manualMedalLevel,
      fans_medal_name: manualMedalLevel > 0 ? '粉丝牌' : '',
      fans_medal_wearing_status: manualMedalLevel > 0,
      guard_level: 0,
    }
    setUsers((prev) => [...prev, candidate])
    setManualName('')
    setAddModalOpen(false)
    toast.success(`已将「${name}」加入抽奖池`)
  }

  return (
    <div className="space-y-4">
      <div className="flex-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Gift className="size-4 text-[var(--brand)]" />
          <h1 className="text-base font-semibold text-foreground m-0">开放平台 · 弹幕抽奖</h1>
          <StatusBadge tone={isCapturing ? 'success' : 'neutral'}>
            {isCapturing ? '正在收集弹幕' : '已暂停收集'}
          </StatusBadge>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant={isCapturing ? 'outline' : 'brand'}
            onClick={() => setIsCapturing((v) => !v)}
          >
            {isCapturing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {isCapturing ? '暂停收集' : '开始收集'}
          </Button>
          <Button
            variant="secondary"
            onClick={handleSimulateEntry}
          >
            <Sparkles className="size-3.5 text-brand" />
            模拟入池
          </Button>
          <Button
            variant="outline"
            onClick={() => setAddModalOpen(true)}
          >
            <UserPlus className="size-3.5" />
            手动添加
          </Button>
          <Button
            variant="outline"
            onClick={() => setObsOpen(true)}
          >
            <Monitor className="size-3.5" />
            OBS 组件
          </Button>
          <Button
            variant="outline"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="size-3.5" />
            开奖记录 ({history.length})
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4 items-start">
        {/* Rules */}
        <Card>
          <CardHeader className="p-3.5 border-b border-border/60">
            <CardTitle className="text-xs font-semibold">抽奖规则配置</CardTitle>
          </CardHeader>
          <CardContent className="p-3.5 space-y-3 text-xs">
            <FormField label="触发来源">
              <Select
                value={option.type}
                onValueChange={(v) => {
                  if (v === 'danmaku' || v === 'gift') setOption((o) => ({ ...o, type: v }))
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="danmaku">弹幕触发</SelectItem>
                  <SelectItem value="gift">礼物触发</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            {option.type === 'danmaku' ? (
              <div className="grid grid-cols-2 gap-2">
                <FormField label="匹配方式">
                  <Select
                    value={option.danmakuFilterType}
                    onValueChange={(v) => {
                      if (v === 'all' || v === 'contains' || v === 'regex') {
                        setOption((o) => ({ ...o, danmakuFilterType: v }))
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">完全匹配</SelectItem>
                      <SelectItem value="contains">包含关键词</SelectItem>
                      <SelectItem value="regex">正则匹配</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="弹幕口令">
                  <Input
                    value={option.danmakuKeyword}
                    onChange={(e) => setOption((o) => ({ ...o, danmakuKeyword: e.target.value }))}
                    placeholder="留空不限内容"
                  />
                </FormField>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <FormField label="指定礼物名称">
                  <Input
                    value={option.giftName}
                    onChange={(e) => setOption((o) => ({ ...o, giftName: e.target.value }))}
                    placeholder="留空任意礼物"
                  />
                </FormField>
                <FormField label="最低价格 (元)">
                  <NumberField
                    min={0}
                    step={0.1}
                    value={option.giftMinPrice}
                    onValueChange={(v) => setOption((o) => ({ ...o, giftMinPrice: v ?? 0 }))}
                  />
                </FormField>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <FormField label="中奖名额">
                <NumberField
                  min={1}
                  max={100}
                  value={option.resultCount}
                  onValueChange={(v) => setOption((o) => ({ ...o, resultCount: v ?? 1 }))}
                />
              </FormField>
              <FormField label="最低粉丝牌等级">
                <NumberField
                  min={0}
                  max={40}
                  value={option.needFanMedal ? option.fanCardLevel : 0}
                  onValueChange={(v) => {
                    const lv = v ?? 0
                    setOption((o) => ({
                      ...o,
                      needFanMedal: lv > 0,
                      fanCardLevel: Math.max(1, lv),
                    }))
                  }}
                />
              </FormField>
            </div>

            <SettingRow
              title="仅限佩戴当前粉丝牌"
              variant="compact"
            >
              <Checkbox
                checked={option.needWearFanMedal}
                onCheckedChange={(v) => setOption((o) => ({ ...o, needWearFanMedal: Boolean(v) }))}
              />
            </SettingRow>

            <SettingRow
              title="仅限大航海成员"
              variant="none"
            >
              <Checkbox
                checked={option.needGuard}
                onCheckedChange={(v) => setOption((o) => ({ ...o, needGuard: Boolean(v) }))}
              />
            </SettingRow>

            <div className="pt-2 flex gap-2">
              <Button
                variant="brand"
                className="flex-1"
                disabled={isDrawing || users.length === 0}
                onClick={() => void handleDraw()}
              >
                <Trophy className="size-3.5" />
                {isDrawing ? '抽取中...' : `开始抽奖 (${users.length} 人)`}
              </Button>
              <Popconfirm
                title="确认清空当前抽奖池与中奖结果吗？"
                confirmText="清空"
                destructive
                onConfirm={() => {
                  setUsers([])
                  setWinners([])
                }}
              >
                <Button
                  variant="outline"
                  disabled={users.length === 0 && winners.length === 0}
                >
                  <RotateCcw className="size-3.5" />
                  重置
                </Button>
              </Popconfirm>
            </div>
          </CardContent>
        </Card>

        {/* Pool & Winners */}
        <div className="space-y-4">
          {winners.length > 0 ? (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardHeader className="p-3.5 border-b border-amber-500/20 flex-row items-center justify-between space-y-0">
                <CardTitle className="text-xs font-semibold flex items-center gap-1.5 text-amber-600 dark:text-amber-300">
                  <Trophy className="size-4" />
                  本次中奖名单 ({winners.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3.5 flex flex-wrap gap-2.5">
                {winners.map((w) => (
                  <div
                    key={getLiveLotteryUserKey(w)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-card"
                  >
                    <Avatar className="size-7">
                      <AvatarImage src={formatLotteryAvatar(w.avatar)} />
                      <AvatarFallback>{w.name.slice(0, 1)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="text-xs font-semibold text-foreground">{w.name}</div>
                      {w.fans_medal_level > 0 ? (
                        <div className="text-[10px] text-muted-foreground">
                          {w.fans_medal_name || '牌子'} Lv.{w.fans_medal_level}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="p-3.5 border-b border-border/60 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-xs font-semibold flex items-center gap-1.5">
                <Users className="size-3.5 text-primary" />
                参与观众池 ({users.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3.5">
              {users.length === 0 ? (
                <Empty
                  title="暂无参与观众"
                  description="开启弹幕收集后，发送符合条件的弹幕或礼物即可自动入池；也可点击上方「模拟入池」测试。"
                  className="py-10"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {users.map((u) => {
                    const key = getLiveLotteryUserKey(u)
                    const isWinner = winners.some((w) => getLiveLotteryUserKey(w) === key)
                    return (
                      <div
                        key={key}
                        className={`flex-between gap-2 p-2 rounded-lg border text-xs ${
                          isWinner
                            ? 'border-amber-500/50 bg-amber-500/10'
                            : 'border-border/60 bg-muted/20'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="size-7 shrink-0">
                            <AvatarImage src={formatLotteryAvatar(u.avatar)} />
                            <AvatarFallback>{u.name.slice(0, 1)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">{u.name}</div>
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              {u.guard_level > 0 ? (
                                <Badge
                                  variant="brand"
                                  size="xs"
                                >
                                  航海
                                </Badge>
                              ) : null}
                              {u.fans_medal_level > 0 ? (
                                <span>
                                  {u.fans_medal_name || '牌子'} {u.fans_medal_level}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label="移出抽奖池"
                          onClick={() =>
                            setUsers((prev) =>
                              prev.filter((item) => getLiveLotteryUserKey(item) !== key),
                            )
                          }
                        >
                          <Trash2 className="size-3 text-muted-foreground" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Manual Add User Dialog */}
      <Dialog
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
      >
        <DialogContent className="sm:max-w-sm p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">手动添加观众</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField
              label="观众名称"
              required
            >
              <Input
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="输入观众昵称"
              />
            </FormField>
            <FormField label="粉丝牌等级">
              <NumberField
                min={0}
                max={40}
                value={manualMedalLevel}
                onValueChange={(v) => setManualMedalLevel(v ?? 0)}
              />
            </FormField>
          </div>
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setAddModalOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              onClick={handleAddManual}
            >
              添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OBS Modal */}
      <Dialog
        open={obsOpen}
        onOpenChange={setObsOpen}
      >
        <DialogContent className="sm:max-w-lg p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">OBS 抽奖浏览器源</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <FormField label="显示版型">
              <Select
                value={obsMode}
                onValueChange={(v) => {
                  if (v) setObsMode(v as typeof obsMode)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="card">标准卡片</SelectItem>
                  <SelectItem value="banner">横向长条</SelectItem>
                  <SelectItem value="compact">悬浮胶囊</SelectItem>
                  <SelectItem value="grid">舞台网格</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="视觉风格">
              <Select
                value={obsStyle}
                onValueChange={(v) => {
                  if (v) setObsStyle(v as typeof obsStyle)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="slate">现代深邃</SelectItem>
                  <SelectItem value="transparent">纯粹悬浮</SelectItem>
                  <SelectItem value="champagne">温润香槟</SelectItem>
                  <SelectItem value="classic">经典暗色</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <FormField label="OBS 浏览器源地址">
            <div className="flex gap-1.5">
              <Input
                readOnly
                value={obsUrl}
                className="font-mono"
              />
              <CopyButton
                text={obsUrl}
                label="复制"
                toastMessage="OBS 抽奖链接已复制"
              />
              <Button
                variant="outline"
                onClick={() => window.open(obsUrl, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </div>
          </FormField>
        </DialogContent>
      </Dialog>

      {/* History Modal */}
      <Dialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm">历史开奖记录</DialogTitle>
          </DialogHeader>
          {history.length === 0 ? (
            <Empty
              description="暂无开奖记录"
              className="py-6"
            />
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-border/60 text-xs">
              {history.map((item) => (
                <div
                  key={item.time}
                  className="py-2.5 space-y-1"
                >
                  <div className="text-[11px] text-muted-foreground font-mono">
                    {new Date(item.time).toLocaleString('zh-CN', { hour12: false })}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.users.map((u) => (
                      <Badge
                        key={getLiveLotteryUserKey(u)}
                        variant="secondary"
                        size="xs"
                      >
                        {u.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          <DialogFooter className="pt-2 border-t border-border/60">
            <Button
              variant="outline"
              onClick={() => setHistory([])}
              disabled={history.length === 0}
            >
              清空记录
            </Button>
            <Button
              variant="brand"
              onClick={() => setHistoryOpen(false)}
            >
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
