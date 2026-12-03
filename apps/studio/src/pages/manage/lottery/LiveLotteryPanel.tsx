import type {
  PointConsumeResult,
  RequestConsumeUserPointModel,
  UpdateLiveLotteryUsersModel,
  LiveLotteryUserInfo,
} from '@vtsuru/api/generated'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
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
  Empty,
  FormField,
  Input,
  NumberField,
  Progress,
  SettingRow,
  SimpleTooltip,
  StatusBadge,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import {
  Disc3,
  History,
  Layers,
  Monitor,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Scissors,
  Shuffle,
  Sparkles,
  Swords,
  Target,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { useStudioDanmakuBridge } from '../../../realtime/useStudioDanmakuBridge'
import { LotteryAddUserModal, LotteryHistoryModal, LotteryObsModal } from './LiveLotteryModals'
import {
  buildLiveLotterySyncBody,
  createDemoLiveUsers,
  DEFAULT_LIVE_LOTTERY_OPTION,
  formatLotteryAvatar,
  getAvatarUrl,
  getLiveLotteryUserKey,
  getSecureRandomInt,
  isLiveUserValid,
  readLocalJson,
  STORAGE_KEY_LIVE_HISTORY,
  STORAGE_KEY_LIVE_OPTION,
  writeLocalJson,
  type LiveLotteryGameMode,
  type LiveLotteryHistoryItem,
  type LiveLotteryOption,
  type ManualUserFormModel,
} from './types'

interface CardState {
  flipped: boolean
  isWinner: boolean
  eliminated: boolean
  highlighted: boolean
}

const GAME_MODES: Array<{
  key: LiveLotteryGameMode
  label: string
  desc: string
  icon: typeof Target
}> = [
  { key: 'single', label: '单个淘汰', desc: '逐个淘汰至剩余名额', icon: Trash2 },
  { key: 'half', label: '减半淘汰', desc: '每轮随机淘汰一半观众', icon: Scissors },
  { key: 'flip', label: '翻牌抽取', desc: '洗牌后翻开中奖卡片', icon: Sparkles },
  { key: 'wheel', label: '转轮抽取', desc: '模拟幸运转轮指针抽取', icon: Disc3 },
  { key: 'cards', label: '抽卡模式', desc: '盲盒卡池随机翻开结果', icon: Layers },
  { key: 'elimination', label: '淘汰赛', desc: '多轮晋级产生最终赢家', icon: Swords },
]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export function LiveLotteryPanel() {
  const { account, isDemoMode } = useAccount()
  const danmakuBridge = useStudioDanmakuBridge({ autoConnect: false })

  const [option, setOption] = useState<LiveLotteryOption>(() => ({
    ...DEFAULT_LIVE_LOTTERY_OPTION,
    ...readLocalJson<Partial<LiveLotteryOption>>(STORAGE_KEY_LIVE_OPTION, {}),
  }))
  const [history, setHistory] = useState<LiveLotteryHistoryItem[]>(() =>
    readLocalJson<LiveLotteryHistoryItem[]>(STORAGE_KEY_LIVE_HISTORY, []),
  )

  const [users, setUsers] = useState<LiveLotteryUserInfo[]>(() =>
    isDemoMode ? createDemoLiveUsers() : [],
  )
  const [winners, setWinners] = useState<LiveLotteryUserInfo[]>([])
  const [cardStates, setCardStates] = useState<Record<string, CardState>>({})

  const [isCapturing, setIsCapturing] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [isFinished, setIsFinished] = useState(false)
  const [progress, setProgress] = useState(0)

  const [addUserOpen, setAddUserOpen] = useState(false)
  const [obsModalOpen, setObsModalOpen] = useState(false)
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)

  const poolEpochRef = useRef(0)
  const mountedRef = useRef(true)
  const pendingChargesRef = useRef<Set<string>>(new Set())
  const lastChargeErrorAtRef = useRef(0)
  const usersRef = useRef(users)

  useEffect(() => {
    usersRef.current = users
  }, [users])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_LIVE_OPTION, option)
  }, [option])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_LIVE_HISTORY, history)
  }, [history])

  const lotteryCode = account?.biliAuthCode?.trim() || ''

  const syncObsUsers = useCallback(
    (
      nextUsers: LiveLotteryUserInfo[],
      nextWinners: LiveLotteryUserInfo[],
      drawing: boolean,
      finished: boolean,
      force = false,
    ) => {
      if (isDemoMode) return
      if (!force && nextUsers.length === 0 && nextWinners.length === 0 && !drawing && !finished) {
        return
      }
      const body = buildLiveLotterySyncBody({
        code: lotteryCode,
        users: nextUsers,
        resultUsers: nextWinners,
        drawing,
        finished,
      })
      void studioPost(
        '/api/lottery/live/update-users',
        body satisfies UpdateLiveLotteryUsersModel,
      ).catch(() => {})
    },
    [isDemoMode, lotteryCode],
  )

  const appendUser = useCallback(
    (user: LiveLotteryUserInfo) => {
      const key = getLiveLotteryUserKey(user)
      if (!key) return
      setUsers((prev) => {
        if (prev.some((u) => getLiveLotteryUserKey(u) === key)) return prev
        const next = [...prev, user]
        syncObsUsers(next, winners, isDrawing, isFinished)
        return next
      })
      setCardStates((prev) =>
        prev[key]
          ? prev
          : {
              ...prev,
              [key]: { flipped: false, isWinner: false, eliminated: false, highlighted: false },
            },
      )
    },
    [isDrawing, isFinished, syncObsUsers, winners],
  )

  // 监听直播间实时弹幕 / 礼物事件
  useEffect(() => {
    return danmakuBridge.onEvent((event) => {
      if (!mountedRef.current || !isCapturing) return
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

      if (option.type === 'danmaku' && option.pointCost > 0 && !isDemoMode) {
        if (pendingChargesRef.current.has(key)) return
        const epoch = poolEpochRef.current
        pendingChargesRef.current.add(key)
        void (async () => {
          try {
            await studioPost<PointConsumeResult>('/api/point/consume-user-point', {
              oId: event.openId || undefined,
              uId: event.uid > 0 ? event.uid : undefined,
              userName: event.uname,
              cost: option.pointCost,
              reason: '参与弹幕抽奖',
            } satisfies RequestConsumeUserPointModel)
            if (!mountedRef.current || epoch !== poolEpochRef.current || !isCapturing) return
            appendUser(candidate)
          } catch (err) {
            const now = Date.now()
            if (mountedRef.current && now - lastChargeErrorAtRef.current > 4000) {
              lastChargeErrorAtRef.current = now
              toast.error(`参与抽奖扣分失败: ${err instanceof Error ? err.message : String(err)}`)
            }
          } finally {
            pendingChargesRef.current.delete(key)
          }
        })()
        return
      }

      appendUser(candidate)
    })
  }, [appendUser, danmakuBridge, isCapturing, isDemoMode, option])

  const handleAddManualUser = (payload: ManualUserFormModel) => {
    const newUser: LiveLotteryUserInfo = {
      uId: Date.now(),
      openId: `manual_${Date.now()}`,
      name: payload.name,
      avatar: formatLotteryAvatar(payload.avatar, 96),
      fans_medal_level: payload.fans_medal_level,
      fans_medal_name: payload.fans_medal_name,
      fans_medal_wearing_status: payload.fans_medal_level > 0,
      guard_level: payload.guard_level,
    }
    appendUser(newUser)
    toast.success(`已添加观众：${newUser.name}`)
    setAddUserOpen(false)
  }

  const handleInjectDemoUser = () => {
    const samples = ['星海漫游者', '云端草莓', '小橘灯', '夜猫听歌中', '雪顶咖啡', '风起青萍']
    const name = `${samples[Math.floor(Math.random() * samples.length)]}#${Math.floor(Math.random() * 90 + 10)}`
    const guard = Math.random() > 0.65 ? 3 : 0
    const medal = Math.floor(Math.random() * 25)
    appendUser({
      uId: Date.now(),
      openId: `mock_${Date.now()}`,
      name,
      avatar: '',
      fans_medal_level: medal,
      fans_medal_name: medal > 0 ? '星辰' : '',
      fans_medal_wearing_status: medal > 0,
      guard_level: guard,
    })
    toast.success(`已模拟观众「${name}」入池`)
  }

  const handleClearPool = () => {
    poolEpochRef.current += 1
    setUsers([])
    setWinners([])
    setCardStates({})
    setIsDrawing(false)
    setIsFinished(false)
    setProgress(0)
    syncObsUsers([], [], false, false, true)
    setClearConfirmOpen(false)
    toast.success('已清空抽奖池')
  }

  const startDraw = async () => {
    const currentPool = usersRef.current
    if (currentPool.length < option.resultCount) {
      toast.warning('当前奖池人数少于抽取人数')
      return
    }
    if (option.lotteryType === 'wheel' && currentPool.length < 2) {
      toast.warning('转轮模式至少需要 2 位观众')
      return
    }

    const drawEpoch = poolEpochRef.current
    setIsDrawing(true)
    setIsFinished(false)
    setWinners([])
    setProgress(0)

    const initialStates: Record<string, CardState> = {}
    for (const u of currentPool) {
      const k = getLiveLotteryUserKey(u)
      if (k)
        initialStates[k] = {
          flipped: false,
          isWinner: false,
          eliminated: false,
          highlighted: false,
        }
    }
    setCardStates(initialStates)
    syncObsUsers(currentPool, [], true, false, true)

    const pool = [...currentPool]
    const target = option.resultCount
    const speedBase = Math.max(120, Math.min(2000, option.animationSpeed || 1000))

    if (
      option.lotteryType === 'wheel' ||
      option.lotteryType === 'flip' ||
      option.lotteryType === 'cards'
    ) {
      const steps = Math.max(8, Math.min(20, Math.round(14 * (speedBase / 1000))))
      const runHighlight = async (step: number): Promise<boolean> => {
        if (step >= steps) return true
        if (!mountedRef.current || drawEpoch !== poolEpochRef.current) {
          setIsDrawing(false)
          return false
        }
        const pick = pool[getSecureRandomInt(pool.length)]
        const pickKey = pick ? getLiveLotteryUserKey(pick) : ''
        setCardStates((prev) => {
          const next: Record<string, CardState> = {}
          for (const [k, v] of Object.entries(prev)) {
            next[k] = { ...v, highlighted: k === pickKey }
          }
          return next
        })
        setProgress(Math.round(((step + 1) / steps) * 90))
        await sleep(Math.max(60, Math.round(speedBase / 10)))
        return runHighlight(step + 1)
      }
      if (!(await runHighlight(0))) return
      while (pool.length > target) {
        pool.splice(getSecureRandomInt(pool.length), 1)
      }
    } else if (option.lotteryType === 'half' || option.lotteryType === 'elimination') {
      const runHalfStep = async (): Promise<boolean> => {
        if (pool.length <= target) return true
        if (!mountedRef.current || drawEpoch !== poolEpochRef.current) {
          setIsDrawing(false)
          return false
        }
        const removeCount = Math.max(1, Math.min(pool.length - target, Math.floor(pool.length / 2)))
        const removedKeys: string[] = []
        for (let i = 0; i < removeCount; i += 1) {
          const removed = pool.splice(getSecureRandomInt(pool.length), 1)[0]
          const rk = removed ? getLiveLotteryUserKey(removed) : ''
          if (rk) removedKeys.push(rk)
        }
        setCardStates((prev) => {
          const next = { ...prev }
          for (const rk of removedKeys) {
            if (next[rk]) next[rk] = { ...next[rk]!, eliminated: true }
          }
          return next
        })
        setProgress(
          Math.floor(((currentPool.length - pool.length) / (currentPool.length - target)) * 100),
        )
        await sleep(Math.max(220, Math.round(speedBase * 0.55)))
        return runHalfStep()
      }
      if (!(await runHalfStep())) return
    } else {
      const runSingleStep = async (): Promise<boolean> => {
        if (pool.length <= target) return true
        if (!mountedRef.current || drawEpoch !== poolEpochRef.current) {
          setIsDrawing(false)
          return false
        }
        const removed = pool.splice(getSecureRandomInt(pool.length), 1)[0]
        const rk = removed ? getLiveLotteryUserKey(removed) : ''
        if (rk) {
          setCardStates((prev) => ({
            ...prev,
            [rk]: {
              ...(prev[rk] ?? {
                flipped: false,
                isWinner: false,
                eliminated: false,
                highlighted: false,
              }),
              eliminated: true,
            },
          }))
        }
        setProgress(
          Math.floor(((currentPool.length - pool.length) / (currentPool.length - target)) * 100),
        )
        const delay = Math.max(80, Math.round(speedBase * 0.35) - pool.length * 8)
        await sleep(Math.max(60, delay))
        return runSingleStep()
      }
      if (!(await runSingleStep())) return
    }

    if (!mountedRef.current || drawEpoch !== poolEpochRef.current) {
      setIsDrawing(false)
      return
    }

    const winnerKeySet = new Set(pool.map((w) => getLiveLotteryUserKey(w)))
    setCardStates((prev) => {
      const next: Record<string, CardState> = {}
      for (const [k, v] of Object.entries(prev)) {
        const won = winnerKeySet.has(k)
        next[k] = {
          ...v,
          highlighted: false,
          eliminated: !won,
          isWinner: won,
          flipped: won,
        }
      }
      return next
    })

    setWinners(pool)
    setIsDrawing(false)
    setIsFinished(true)
    setProgress(100)
    syncObsUsers(currentPool, pool, false, true, true)
    setHistory((prev) => [{ users: pool, time: Date.now() }, ...prev])
    toast.success(`抽奖完成，已产生 ${pool.length} 位中奖者：${pool.map((w) => w.name).join('、')}`)
  }

  const bridgeTone = danmakuBridge.isServerFetcherOnline
    ? 'success'
    : danmakuBridge.status === 'connected'
      ? 'success'
      : danmakuBridge.status === 'connecting'
        ? 'warning'
        : 'neutral'

  return (
    <div className="space-y-3">
      {/* 顶部控制条 */}
      <Card>
        <CardContent className="p-3.5 flex-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge
              tone={isCapturing ? 'success' : 'neutral'}
              pulse={isCapturing}
            >
              {isCapturing ? '正在抓取弹幕/送礼' : '已暂停采集'}
            </StatusBadge>
            <StatusBadge tone={bridgeTone}>
              {danmakuBridge.isServerFetcherOnline
                ? 'EventFetcher 在线'
                : danmakuBridge.status === 'connected'
                  ? '网页弹幕已连接'
                  : '弹幕源未连接'}
            </StatusBadge>
            <Badge variant="brand">奖池观众: {users.length} 人</Badge>
            {winners.length > 0 ? (
              <Badge variant="warning">中奖人数: {winners.length} 人</Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!danmakuBridge.isServerFetcherOnline ? (
              <Button
                variant="outline"
                onClick={() =>
                  danmakuBridge.status === 'connected'
                    ? danmakuBridge.disconnect()
                    : void danmakuBridge.connect()
                }
              >
                <Radio className="size-3.5" />
                {danmakuBridge.status === 'connected' ? '断开弹幕源' : '连接弹幕源'}
              </Button>
            ) : null}

            <Button
              variant={isCapturing ? 'outline' : 'default'}
              onClick={() => setIsCapturing((v) => !v)}
            >
              {isCapturing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              {isCapturing ? '暂停收集' : '开始收集观众'}
            </Button>

            <Button
              variant="brand"
              disabled={users.length === 0 || isDrawing}
              onClick={() => void startDraw()}
            >
              <Sparkles className="size-3.5" />
              {isDrawing ? '抽取中...' : '开始抽取'}
            </Button>

            {isDemoMode ? (
              <Button
                variant="outline"
                onClick={handleInjectDemoUser}
              >
                <Shuffle className="size-3.5" />
                模拟入池 (+1)
              </Button>
            ) : null}

            <Button
              variant="outline"
              onClick={() => setAddUserOpen(true)}
            >
              <UserPlus className="size-3.5" />
              手动加人
            </Button>

            <Button
              variant="outline"
              onClick={() => setObsModalOpen(true)}
            >
              <Monitor className="size-3.5" />
              OBS 组件大屏
            </Button>

            <Button
              variant="outline"
              onClick={() => setHistoryModalOpen(true)}
            >
              <History className="size-3.5" />
              历史 ({history.length})
            </Button>

            <Button
              variant="ghost"
              className="text-destructive hover:bg-destructive/10"
              disabled={users.length === 0 || isDrawing}
              onClick={() => setClearConfirmOpen(true)}
            >
              清空奖池
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 奖池与设置分栏 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Users className="size-4 text-muted-foreground" />
              实时奖池观众卡片
            </CardTitle>
            {winners.length > 0 ? (
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                本轮中奖：{winners.map((w) => w.name).join('、')}
              </span>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-3">
            {isDrawing ? <Progress value={progress} /> : null}

            {users.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[520px] overflow-y-auto p-0.5 scrollbar-thin">
                {users.map((user) => {
                  const key = getLiveLotteryUserKey(user) || user.name
                  const state = cardStates[key]
                  return (
                    <div
                      key={key}
                      className={`group relative flex flex-col items-center p-2.5 rounded-lg border text-center transition-all ${
                        state?.isWinner
                          ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500'
                          : state?.highlighted
                            ? 'border-brand bg-brand-soft ring-1 ring-brand scale-[1.03]'
                            : state?.eliminated
                              ? 'border-border bg-card/40 opacity-35 scale-95'
                              : 'border-border bg-card'
                      }`}
                    >
                      <Avatar className="size-9 mb-1.5 border border-border">
                        <AvatarImage src={getAvatarUrl(user.avatar)} />
                        <AvatarFallback>{user.name.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <SimpleTooltip content={user.name}>
                        <span className="text-xs font-medium text-foreground truncate w-full">
                          {user.name}
                        </span>
                      </SimpleTooltip>
                      <div className="mt-1 flex items-center justify-center gap-1 flex-wrap">
                        {state?.isWinner ? (
                          <Badge
                            variant="warning"
                            size="xs"
                          >
                            中奖
                          </Badge>
                        ) : null}
                        {user.guard_level > 0 ? (
                          <Badge
                            variant="secondary"
                            size="xs"
                          >
                            舰长
                          </Badge>
                        ) : null}
                        {user.fans_medal_level > 0 ? (
                          <Badge
                            variant="outline"
                            size="xs"
                          >
                            Lv.{user.fans_medal_level}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <Empty
                title="暂无观众加入"
                description="请点击「开始收集观众」让观众发送弹幕或礼物参与，也可手动添加。"
              />
            )}
          </CardContent>
        </Card>

        {/* 右侧设置 */}
        <div className="lg:col-span-4 space-y-3">
          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Target className="size-4 text-muted-foreground" />
                参与规则
              </CardTitle>
              <Button
                variant="ghost"
                size="xs"
                disabled={isCapturing}
                onClick={() => {
                  setOption(DEFAULT_LIVE_LOTTERY_OPTION)
                  toast.info('已恢复默认抽奖规则')
                }}
              >
                <RotateCcw className="size-3" />
                恢复默认
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <FormField label="参与方式">
                <ToggleGroup
                  value={[option.type]}
                  disabled={isCapturing || isDrawing}
                  onValueChange={(vals) => {
                    const next = vals[0]
                    if (next === 'danmaku' || next === 'gift') {
                      setOption((prev) => ({ ...prev, type: next }))
                    }
                  }}
                >
                  <ToggleGroupItem
                    value="danmaku"
                    variant="outline"
                    size="sm"
                  >
                    弹幕
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="gift"
                    variant="outline"
                    size="sm"
                  >
                    礼物
                  </ToggleGroupItem>
                </ToggleGroup>
              </FormField>

              {option.type === 'danmaku' ? (
                <>
                  <FormField label="弹幕关键词（留空则任意弹幕）">
                    <Input
                      value={option.danmakuKeyword}
                      disabled={isCapturing}
                      placeholder="例如：参与抽奖"
                      onChange={(e) =>
                        setOption((prev) => ({ ...prev, danmakuKeyword: e.target.value }))
                      }
                    />
                  </FormField>

                  {option.danmakuKeyword ? (
                    <FormField label="关键词匹配规则">
                      <ToggleGroup
                        value={[option.danmakuFilterType]}
                        disabled={isCapturing}
                        onValueChange={(vals) => {
                          const next = vals[0]
                          if (next === 'all' || next === 'contains' || next === 'regex') {
                            setOption((prev) => ({ ...prev, danmakuFilterType: next }))
                          }
                        }}
                      >
                        <ToggleGroupItem
                          value="all"
                          variant="outline"
                          size="sm"
                        >
                          完全一致
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="contains"
                          variant="outline"
                          size="sm"
                        >
                          包含
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="regex"
                          variant="outline"
                          size="sm"
                        >
                          正则
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </FormField>
                  ) : null}

                  <FormField label="参与扣除积分（0 表示不扣分）">
                    <NumberField
                      value={option.pointCost}
                      min={0}
                      disabled={isCapturing}
                      onValueChange={(v) =>
                        setOption((prev) => ({ ...prev, pointCost: Math.max(0, v ?? 0) }))
                      }
                    />
                  </FormField>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <FormField label="最低价格 (元)">
                    <NumberField
                      value={option.giftMinPrice}
                      min={0}
                      step={0.1}
                      disabled={isCapturing}
                      onValueChange={(v) =>
                        setOption((prev) => ({ ...prev, giftMinPrice: Math.max(0, v ?? 0) }))
                      }
                    />
                  </FormField>
                  <FormField label="指定礼物名称">
                    <Input
                      value={option.giftName}
                      disabled={isCapturing}
                      placeholder="留空不限"
                      onChange={(e) => setOption((prev) => ({ ...prev, giftName: e.target.value }))}
                    />
                  </FormField>
                </div>
              )}

              <div className="flex items-center gap-4 flex-wrap text-xs pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={option.needGuard}
                    disabled={isCapturing}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needGuard: Boolean(v) }))
                    }
                  />
                  <span>仅限舰长</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={option.needFanMedal}
                    disabled={isCapturing}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needFanMedal: Boolean(v) }))
                    }
                  />
                  <span>需要粉丝牌</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={option.needWearFanMedal}
                    disabled={isCapturing}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needWearFanMedal: Boolean(v) }))
                    }
                  />
                  <span>需佩戴</span>
                </label>
              </div>

              {option.needFanMedal ? (
                <SettingRow
                  variant="compact"
                  title="最低粉丝牌等级"
                >
                  <NumberField
                    value={option.fanCardLevel}
                    min={1}
                    max={50}
                    disabled={isCapturing}
                    className="w-28"
                    onValueChange={(v) =>
                      setOption((prev) => ({ ...prev, fanCardLevel: Math.max(1, v ?? 1) }))
                    }
                  />
                </SettingRow>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Sparkles className="size-4 text-amber-500" />
                玩法设置
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="抽取人数">
                  <NumberField
                    value={option.resultCount}
                    min={1}
                    max={50}
                    disabled={isCapturing || isDrawing}
                    onValueChange={(v) =>
                      setOption((prev) => ({ ...prev, resultCount: Math.max(1, v ?? 1) }))
                    }
                  />
                </FormField>
                <FormField label="动画速度 (ms)">
                  <NumberField
                    value={option.animationSpeed}
                    min={100}
                    max={5000}
                    step={100}
                    disabled={isDrawing}
                    onValueChange={(v) =>
                      setOption((prev) => ({ ...prev, animationSpeed: Math.max(100, v ?? 1000) }))
                    }
                  />
                </FormField>
              </div>

              <FormField label="玩法模式">
                <div className="grid grid-cols-2 gap-2">
                  {GAME_MODES.map((mode) => {
                    const Icon = mode.icon
                    const active = option.lotteryType === mode.key
                    const disabled = isDrawing || (mode.key === 'wheel' && users.length < 2)
                    return (
                      <Button
                        key={mode.key}
                        variant={active ? 'brand' : 'outline'}
                        disabled={disabled}
                        className="h-auto flex-col py-2 px-2 gap-0.5 text-center whitespace-normal"
                        onClick={() => setOption((prev) => ({ ...prev, lotteryType: mode.key }))}
                      >
                        <Icon className="size-4" />
                        <span className="font-semibold">{mode.label}</span>
                        <span className="text-[10px] opacity-80 font-normal leading-tight">
                          {mode.desc}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </FormField>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 弹窗 */}
      <LotteryAddUserModal
        open={addUserOpen}
        onOpenChange={setAddUserOpen}
        onSubmit={handleAddManualUser}
      />
      <LotteryHistoryModal
        open={historyModalOpen}
        onOpenChange={setHistoryModalOpen}
        history={history}
        onRemove={(time) => setHistory((prev) => prev.filter((item) => item.time !== time))}
        onClear={() => {
          setHistory([])
          toast.info('已清空直播抽奖历史')
        }}
      />
      <LotteryObsModal
        open={obsModalOpen}
        onOpenChange={setObsModalOpen}
        userId={account?.id}
        code={lotteryCode}
        poolUsers={users}
        winnerUsers={winners}
        keyword={option.danmakuKeyword}
      />

      <AlertDialog
        open={clearConfirmOpen}
        onOpenChange={setClearConfirmOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空当前抽奖池？</AlertDialogTitle>
            <AlertDialogDescription>
              确定清空当前收集的 {users.length} 位观众吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleClearPool}
            >
              确认清空
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
