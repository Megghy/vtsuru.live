import { getDefaultApiClient, unwrapOk, type APIRoot } from '@vtsuru/api'
import type { LotteryUserInfo, ResponseLotteryModel } from '@vtsuru/api/generated'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CaptchaWidget,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Empty,
  Input,
  NumberField,
  Separator,
  ToggleGroup,
  ToggleGroupItem,
  toast,
} from '@vtsuru/ui'
import { Download, History, Link2, Play, Settings2, Target, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useAccountDemoMode } from '../../../auth/useAccount'
import {
  createDemoDynamicUsers,
  DEFAULT_DYNAMIC_LOTTERY_OPTION,
  formatLotteryTime,
  getAvatarUrl,
  getSecureRandomInt,
  parseDynamicId,
  readLocalJson,
  STORAGE_KEY_DYNAMIC_HISTORY,
  STORAGE_KEY_DYNAMIC_OPTION,
  writeLocalJson,
  type DynamicLotteryHistoryItem,
  type DynamicLotteryOption,
} from './types'

function isDynamicUserValid(u: LotteryUserInfo, option: DynamicLotteryOption): boolean {
  if (option.needVIP && !u.isVIP) return false
  if (option.needFanCard && (u.card?.level ?? -1) < option.fanCardLevel) return false
  if (option.needGuard && !u.card?.isGuard) return false
  if (option.needCharge && !u.card?.isCharge) return false
  return true
}

function escapeCsvCell(val: string | number): string {
  return `"${String(val).replace(/"/g, '""')}"`
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function dedupeUsers(users: LotteryUserInfo[]): LotteryUserInfo[] {
  const seen = new Set<number>()
  const result: LotteryUserInfo[] = []
  for (const u of users) {
    if (!seen.has(u.uId)) {
      seen.add(u.uId)
      result.push(u)
    }
  }
  return result
}

export function DynamicLotteryPanel() {
  const isDemoMode = useAccountDemoMode()

  const [option, setOption] = useState<DynamicLotteryOption>(() => ({
    ...DEFAULT_DYNAMIC_LOTTERY_OPTION,
    ...readLocalJson<Partial<DynamicLotteryOption>>(STORAGE_KEY_DYNAMIC_OPTION, {}),
  }))
  const [history, setHistory] = useState<DynamicLotteryHistoryItem[]>(() =>
    readLocalJson<DynamicLotteryHistoryItem[]>(STORAGE_KEY_DYNAMIC_HISTORY, []),
  )

  const [inputDynamic, setInputDynamic] = useState(
    isDemoMode ? 'https://t.bilibili.com/9876543210' : '',
  )
  const [dynamicType, setDynamicType] = useState<'comment' | 'forward'>('comment')
  const [commentUsers, setCommentUsers] = useState<LotteryUserInfo[]>(() =>
    isDemoMode ? createDemoDynamicUsers() : [],
  )
  const [forwardUsers, setForwardUsers] = useState<LotteryUserInfo[]>([])

  const [turnstileToken, setTurnstileToken] = useState('')
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0)
  const tokenRef = useRef('')

  useEffect(() => {
    tokenRef.current = turnstileToken
  }, [turnstileToken])

  const [isFetching, setIsFetching] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const [rollingId, setRollingId] = useState<number | null>(null)
  const [eliminatedIds, setEliminatedIds] = useState<Set<number>>(new Set())
  const [winners, setWinners] = useState<LotteryUserInfo[]>([])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_DYNAMIC_OPTION, option)
  }, [option])

  useEffect(() => {
    writeLocalJson(STORAGE_KEY_DYNAMIC_HISTORY, history)
  }, [history])

  const dynamicId = useMemo(() => parseDynamicId(inputDynamic), [inputDynamic])
  const currentUsers = dynamicType === 'comment' ? commentUsers : forwardUsers

  const validUsers = useMemo(
    () => currentUsers.filter((u) => isDynamicUserValid(u, option)),
    [currentUsers, option],
  )

  const requestWithCaptcha = async (targetId: string, kind: 'comment' | 'forward') => {
    const endpoint = kind === 'comment' ? '/api/lottery/comments' : '/api/lottery/forward'
    const runOnce = async (token: string) => {
      const resp = await getDefaultApiClient().request<APIRoot<ResponseLotteryModel>>(endpoint, {
        method: 'GET',
        params: { id: targetId },
        headers: { Turnstile: token },
      })
      return unwrapOk(resp, '拉取动态数据失败')
    }

    try {
      return await runOnce(tokenRef.current)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!msg.toLowerCase().includes('captcha') && !msg.includes('验证')) {
        throw err
      }
      // 刷新验证码后等待新 token 并重试一次
      setTurnstileToken('')
      setCaptchaResetSignal((s) => s + 1)
      const nextToken = await new Promise<string>((resolve, reject) => {
        const started = Date.now()
        const timer = window.setInterval(() => {
          if (tokenRef.current) {
            window.clearInterval(timer)
            resolve(tokenRef.current)
          } else if (Date.now() - started > 15_000) {
            window.clearInterval(timer)
            reject(new Error('安全验证超时，请重试'))
          }
        }, 250)
      })
      return runOnce(nextToken)
    }
  }

  const handleFetchDynamicUsers = async () => {
    if (!dynamicId) {
      toast.error('请输入正确的 B 站动态 ID 或动态链接')
      return
    }
    if (isDemoMode) {
      const demo = createDemoDynamicUsers()
      if (dynamicType === 'comment') setCommentUsers(demo)
      else setForwardUsers(demo)
      setWinners([])
      setEliminatedIds(new Set())
      toast.success(`演示模式已载入 ${demo.length} 条用户数据`)
      return
    }
    if (!turnstileToken) {
      toast.warning('请先完成安全验证')
      return
    }

    setIsFetching(true)
    try {
      const data = await requestWithCaptcha(dynamicId, dynamicType)
      const unique = dedupeUsers(data.users ?? [])
      if (dynamicType === 'comment') setCommentUsers(unique)
      else setForwardUsers(unique)
      setWinners([])
      setEliminatedIds(new Set())
      toast.success(`成功拉取 ${unique.length} 条用户数据`)
    } catch (err) {
      toast.error(`拉取失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setTurnstileToken('')
      setCaptchaResetSignal((s) => s + 1)
      setIsFetching(false)
    }
  }

  const handleStartLottery = async () => {
    if (validUsers.length < option.resultCount) {
      toast.warning('符合筛选条件的有效用户数不足')
      return
    }
    setIsDrawing(true)
    setWinners([])
    setEliminatedIds(new Set())

    try {
      const pool = [...validUsers]
      const target = option.resultCount
      const stepEliminate = async (): Promise<void> => {
        if (pool.length <= target) return
        const rollingUser = pool[getSecureRandomInt(pool.length)]
        if (rollingUser) setRollingId(rollingUser.uId)
        const removed = pool.splice(getSecureRandomInt(pool.length), 1)[0]
        if (removed) {
          setEliminatedIds((prev) => new Set(prev).add(removed.uId))
        }
        await sleep(pool.length > 30 ? 60 : 220)
        await stepEliminate()
      }
      await stepEliminate()
      setRollingId(null)
      setWinners(pool)
      setHistory((prev) => [
        {
          users: pool,
          time: Date.now(),
          type: dynamicType,
          url: dynamicId ? `https://t.bilibili.com/${dynamicId}` : inputDynamic,
        },
        ...prev,
      ])
      toast.success(`动态抽奖完成：${pool.map((w) => w.name).join('、')}`)
    } finally {
      setIsDrawing(false)
    }
  }

  const handleExportCsv = () => {
    if (winners.length === 0) return
    const rows = [
      ['用户名', 'UID', '等级'].map(escapeCsvCell).join(','),
      ...winners.map((u) => [u.name, u.uId, u.level ?? ''].map(escapeCsvCell).join(',')),
    ]
    const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `dynamic-lottery-${Date.now()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('中奖名单已导出 CSV')
  }

  const winnerUidSet = useMemo(() => new Set(winners.map((w) => w.uId)), [winners])

  return (
    <div className="space-y-3">
      {/* 动态拉取卡片 */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Link2 className="size-4 text-muted-foreground" />
            输入动态或视频链接
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <ToggleGroup
              value={[dynamicType]}
              onValueChange={(vals) => {
                const next = vals[0]
                if (next === 'comment' || next === 'forward') setDynamicType(next)
              }}
            >
              <ToggleGroupItem
                value="comment"
                variant="outline"
                size="sm"
              >
                评论抽奖
              </ToggleGroupItem>
              <ToggleGroupItem
                value="forward"
                variant="outline"
                size="sm"
              >
                转发抽奖
              </ToggleGroupItem>
            </ToggleGroup>

            <div className="flex items-center gap-2 flex-1 min-w-64">
              <Input
                value={inputDynamic}
                placeholder="输入 B 站动态 ID 或链接（如 https://t.bilibili.com/123456）"
                className="flex-1"
                onChange={(e) => setInputDynamic(e.target.value)}
              />
              <Button
                variant="brand"
                disabled={isFetching || (!isDemoMode && !turnstileToken)}
                onClick={() => void handleFetchDynamicUsers()}
              >
                {isFetching ? '拉取中...' : '拉取用户数据'}
              </Button>
            </div>
          </div>

          <CaptchaWidget
            token={turnstileToken}
            onTokenChange={setTurnstileToken}
            isDemoFallback={isDemoMode}
            resetSignal={captchaResetSignal}
            action="lottery"
          />
        </CardContent>
      </Card>

      {/* 主控制区 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0 flex-wrap gap-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Target className="size-4 text-muted-foreground" />
              候选观众与中奖结果
              <Badge
                variant="secondary"
                size="xs"
              >
                合格 {validUsers.length} / 总计 {currentUsers.length}
              </Badge>
            </CardTitle>

            <div className="flex items-center gap-2">
              {winners.length > 0 ? (
                <Button
                  variant="outline"
                  onClick={handleExportCsv}
                >
                  <Download className="size-3.5" />
                  导出中奖 CSV
                </Button>
              ) : null}
              <Button
                variant="brand"
                disabled={validUsers.length === 0 || isDrawing}
                onClick={() => void handleStartLottery()}
              >
                <Play className="size-3.5" />
                {isDrawing ? '抽取中...' : `开始抽奖 (抽取 ${option.resultCount} 人)`}
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            {validUsers.length > 0 ? (
              <div className="flex flex-wrap gap-2 max-h-[460px] overflow-y-auto p-1 scrollbar-thin">
                {validUsers.map((user) => {
                  const won = winnerUidSet.has(user.uId)
                  const eliminated = eliminatedIds.has(user.uId)
                  const rolling = rollingId === user.uId
                  return (
                    <div
                      key={user.uId}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition-all ${
                        won
                          ? 'border-amber-500 bg-amber-500/10 font-bold ring-1 ring-amber-500 text-amber-600 dark:text-amber-400'
                          : rolling
                            ? 'border-brand ring-2 ring-brand bg-brand-soft scale-105'
                            : eliminated
                              ? 'border-border opacity-30'
                              : 'border-border bg-card'
                      }`}
                    >
                      <Avatar className="size-5">
                        <AvatarImage src={getAvatarUrl(user.avatar)} />
                        <AvatarFallback>{user.name.slice(0, 1)}</AvatarFallback>
                      </Avatar>
                      <span className="truncate max-w-28">{user.name}</span>
                      {user.card?.isGuard ? (
                        <Badge
                          variant="secondary"
                          size="xs"
                        >
                          舰长
                        </Badge>
                      ) : null}
                      {won ? (
                        <Badge
                          variant="warning"
                          size="xs"
                        >
                          中奖
                        </Badge>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : (
              <Empty
                title="暂无候选观众"
                description="请输入 B 站动态链接并拉取评论或转发名单"
              />
            )}
          </CardContent>
        </Card>

        {/* 右侧过滤与历史 */}
        <div className="lg:col-span-4 space-y-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Settings2 className="size-4 text-muted-foreground" />
                抽选条件与过滤
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex-between gap-3">
                <span className="text-xs font-medium text-foreground">抽取人数</span>
                <NumberField
                  value={option.resultCount}
                  min={1}
                  max={100}
                  className="w-28 font-mono"
                  onValueChange={(v) =>
                    setOption((prev) => ({ ...prev, resultCount: Math.max(1, v ?? 1) }))
                  }
                />
              </div>

              <Separator />

              <div className="space-y-2.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <Checkbox
                    checked={option.needVIP}
                    onCheckedChange={(v) => setOption((prev) => ({ ...prev, needVIP: Boolean(v) }))}
                  />
                  <span>仅限大会员</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <Checkbox
                    checked={option.needGuard}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needGuard: Boolean(v) }))
                    }
                  />
                  <span>仅限大航海舰长</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <Checkbox
                    checked={option.needCharge}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needCharge: Boolean(v) }))
                    }
                  />
                  <span>仅限充电用户</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <Checkbox
                    checked={option.needFanCard}
                    onCheckedChange={(v) =>
                      setOption((prev) => ({ ...prev, needFanCard: Boolean(v) }))
                    }
                  />
                  <span>限制粉丝牌等级</span>
                </label>

                {option.needFanCard ? (
                  <div className="pl-6 flex items-center gap-2">
                    <span className="text-muted-foreground">最低等级:</span>
                    <NumberField
                      value={option.fanCardLevel}
                      min={1}
                      max={40}
                      className="w-24 font-mono"
                      onValueChange={(v) =>
                        setOption((prev) => ({ ...prev, fanCardLevel: Math.max(1, v ?? 1) }))
                      }
                    />
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <History className="size-4 text-muted-foreground" />
                动态抽奖历史 ({history.length})
              </CardTitle>
              {history.length > 0 ? (
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-destructive"
                  onClick={() => {
                    setHistory([])
                    toast.info('已清空动态抽奖历史')
                  }}
                >
                  <Trash2 className="size-3" />
                  清空
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {history.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
                  {history.slice(0, 10).map((item) => (
                    <div
                      key={item.time}
                      className="rounded-md border border-border p-2 text-xs space-y-1"
                    >
                      <div className="flex-between gap-2">
                        <Badge
                          variant="outline"
                          size="xs"
                        >
                          {item.type === 'comment' ? '评论' : '转发'}
                        </Badge>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {formatLotteryTime(item.time)}
                        </span>
                      </div>
                      <div className="font-medium text-foreground">
                        中奖：{item.users.map((u) => u.name).join('、')}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty title="暂无动态开奖记录" />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
