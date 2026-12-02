import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { getDefaultApiClient, getDefaultAuthSession, type APIRoot } from '@vtsuru/api'
import type {
  ExchangeAccountBiliAuthResponse,
  ResponseBiliAuthModel,
  ResponseBiliAuthStatusV2,
} from '@vtsuru/api/generated'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  Popconfirm,
  Separator,
  Spin,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  LogOut,
  Play,
  Radio,
  ShieldCheck,
  Tv,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

const STORAGE_BILI_AUTH_KEY = 'Bili.Auth.Key'
const DEFAULT_USER_HOME = '/manage/user/points'

const STEPS = [
  { title: '发起认证', detail: '获取一次性弹幕认证码' },
  { title: '直播间确认', detail: '发送弹幕确认账号归属' },
  { title: '自动登录', detail: '一步完成连接并返回' },
] as const

function generateGuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `bili-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function readOrCreateGuidKey(): string {
  if (typeof localStorage === 'undefined') return generateGuid()
  const existing = localStorage.getItem(STORAGE_BILI_AUTH_KEY)
  if (existing && existing.trim()) return existing.trim()
  const fresh = generateGuid()
  localStorage.setItem(STORAGE_BILI_AUTH_KEY, fresh)
  return fresh
}

function writeGuidKey(key: string): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(STORAGE_BILI_AUTH_KEY, key)
}

function sanitizeRedirectPath(raw: string | null | undefined): string {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return DEFAULT_USER_HOME
  }
  return trimmed
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export default function BiliAuthPage() {
  const navigate = useNavigate()
  const { account, biliAuth, isDemoMode, enterDemoMode, refreshAccount, logout } = useAccount()

  const [guidKey, setGuidKey] = useState<string>(readOrCreateGuidKey)
  const guidKeyRef = useRef(guidKey)

  useEffect(() => {
    guidKeyRef.current = guidKey
  }, [guidKey])

  const [startModel, setStartModel] = useState<ResponseBiliAuthStatusV2 | null>(null)
  const [phase, setPhase] = useState<
    'ready' | 'verifying' | 'timeout' | 'exchanging' | 'error' | 'success'
  >(() => (biliAuth?.isAuthed || account?.isBiliVerified ? 'success' : 'ready'))
  const [timeLeftMs, setTimeLeftMs] = useState(0)
  const [isStarting, setIsStarting] = useState(false)
  const [exchangeError, setExchangeError] = useState('')
  const [completedAction, setCompletedAction] = useState<string | null>(null)
  const exchangeRunningRef = useRef(false)

  const redirectTarget = useMemo(() => {
    if (typeof window === 'undefined') return DEFAULT_USER_HOME
    return sanitizeRedirectPath(new URLSearchParams(window.location.search).get('redirect'))
  }, [])
  const hasCustomRedirect = redirectTarget !== DEFAULT_USER_HOME

  const biliInfoQuery = useQuery({
    queryKey: ['site', 'bili-auth-info', account?.id ?? 0],
    queryFn: async () => {
      const res = await getDefaultApiClient().request<APIRoot<ResponseBiliAuthModel>>(
        '/api/bili-auth/info',
        { method: 'GET' },
      )
      return res.code === 200 ? res.data : null
    },
    enabled: Boolean(account && !isDemoMode),
    staleTime: 60_000,
    retry: false,
  })

  const alreadyBoundAccount = Boolean(
    biliAuth?.isAuthed || (account?.id && (account.isBiliVerified || biliInfoQuery.data?.id)),
  )
  const isBindingExistingAccount = Boolean(account?.id && !alreadyBoundAccount)
  const effectivePhase = alreadyBoundAccount && phase === 'ready' ? 'success' : phase

  const rotateGuidKey = useCallback(() => {
    const next = generateGuid()
    writeGuidKey(next)
    setGuidKey(next)
    guidKeyRef.current = next
    return next
  }, [])

  const finishWithExchange = useCallback(
    async (key: string) => {
      if (exchangeRunningRef.current) return
      exchangeRunningRef.current = true
      setPhase('exchanging')
      setExchangeError('')
      try {
        const res = await getDefaultApiClient().request<APIRoot<ExchangeAccountBiliAuthResponse>>(
          '/api/account/bili-auth/exchange',
          {
            method: 'POST',
            body: { key },
          },
        )
        if (res.code !== 200 || !res.data?.token) {
          throw new Error(res.message || '未能完成站内账号连接')
        }
        getDefaultAuthSession().setToken(res.data.token)
        await refreshAccount()
        setCompletedAction(res.data.action)
        rotateGuidKey()

        const tip =
          res.data.action === 'created'
            ? '认证成功，已自动创建并登录账号'
            : res.data.action === 'bound'
              ? '已成功绑定 Bilibili 账号'
              : 'Bilibili 一键登录成功'
        toast.success(tip)
        setPhase('success')
        void navigate({ to: redirectTarget as never })
      } catch (err) {
        rotateGuidKey()
        setExchangeError(err instanceof Error ? err.message : String(err))
        setPhase('error')
      } finally {
        exchangeRunningRef.current = false
      }
    },
    [navigate, redirectTarget, refreshAccount, rotateGuidKey],
  )

  const syncStatus = useCallback(async () => {
    const key = guidKeyRef.current
    const res = await getDefaultApiClient().request<APIRoot<ResponseBiliAuthStatusV2>>(
      '/api/bili-auth/status',
      {
        method: 'GET',
        params: { key },
      },
    )
    if (key !== guidKeyRef.current) return
    if (res.code === 201 && res.data) {
      setStartModel(res.data)
      const left = Math.max(0, res.data.endAt - Date.now())
      setTimeLeftMs(left)
      setPhase(left <= 0 ? 'timeout' : 'verifying')
      return
    }
    if (res.code === 200) {
      await finishWithExchange(key)
      return
    }
    if (res.code === 400 && phase === 'verifying') {
      setPhase('timeout')
      toast.error('认证已超时')
    }
  }, [finishWithExchange, phase])

  // 挂载时尝试恢复未完成的认证会话
  useEffect(() => {
    if (alreadyBoundAccount || isDemoMode) return
    void syncStatus().catch(() => {
      // 忽略无会话或离线时的恢复探测错误
    })
  }, [alreadyBoundAccount, isDemoMode, syncStatus])

  // 验证中：每秒倒计时 + 每 2.5 秒轮询后端状态
  useEffect(() => {
    if (effectivePhase !== 'verifying' || !startModel) return

    const countdownTimer = window.setInterval(() => {
      const left = Math.max(0, startModel.endAt - Date.now())
      setTimeLeftMs(left)
      if (left <= 0) {
        setPhase('timeout')
      }
    }, 1000)

    const pollTimer = window.setInterval(() => {
      void syncStatus().catch(() => {
        // 忽略单次轮询网络抖动
      })
    }, 2500)

    return () => {
      window.clearInterval(countdownTimer)
      window.clearInterval(pollTimer)
    }
  }, [effectivePhase, startModel, syncStatus])

  const handleStartVerify = async () => {
    setIsStarting(true)
    setExchangeError('')
    try {
      const res = await getDefaultApiClient().request<APIRoot<ResponseBiliAuthStatusV2>>(
        '/api/bili-auth/start',
        {
          method: 'POST',
          params: { key: guidKeyRef.current },
        },
      )
      if (res.code !== 200 || !res.data) {
        throw new Error(res.message || '无法开启认证流程')
      }
      setStartModel(res.data)
      const left = Math.max(0, res.data.endAt - Date.now())
      setTimeLeftMs(left)
      setPhase(left <= 0 ? 'timeout' : 'verifying')
      toast.info('认证已开始，请前往直播间发送认证码')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '无法开启认证流程')
    } finally {
      setIsStarting(false)
    }
  }

  const handleRestart = () => {
    setStartModel(null)
    setExchangeError('')
    setCompletedAction(null)
    rotateGuidKey()
    setPhase('ready')
  }

  const handleSwitchAndLogout = () => {
    logout()
    setStartModel(null)
    setExchangeError('')
    setCompletedAction(null)
    rotateGuidKey()
    setPhase('ready')
    toast.info('已退出当前账号，可使用其他 B 站账号重新认证')
  }

  const handleSimulateDemo = () => {
    enterDemoMode()
    setCompletedAction('logged_in')
    setPhase('success')
    toast.success('已通过演示模式完成观众快捷认证')
  }

  const stepIndex =
    effectivePhase === 'ready'
      ? 0
      : effectivePhase === 'verifying' || effectivePhase === 'timeout'
        ? 1
        : 2

  const boundName = biliInfoQuery.data?.name || biliAuth?.name || account?.name || 'B 站用户'
  const boundUid = biliInfoQuery.data?.userId || biliAuth?.uid || account?.biliId || 0

  return (
    <div className="min-h-screen flex flex-col bg-muted/35 text-foreground">
      <PublicSiteHeader />

      <div className="flex-1 flex-center px-4 py-8 sm:py-10">
        <SurfaceCard
          padding="none"
          className="w-full max-w-[1040px] min-h-[600px] overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(320px,0.88fr)_minmax(420px,1.12fr)] shadow-[var(--shadow-2)]"
        >
          {/* 左侧流程说明 */}
          <section className="flex flex-col justify-between gap-8 p-7 sm:p-10 bg-pink-500/[0.06] border-b lg:border-b-0 lg:border-r border-border">
            <div className="space-y-8">
              <div className="flex items-center gap-3">
                <span className="flex-center size-11 rounded-xl bg-[#fb7299] text-white shadow-sm">
                  <Tv className="size-5" />
                </span>
                <div className="flex items-center gap-1.5 text-base font-bold text-foreground">
                  <span>VTsuru</span>
                  <span className="text-muted-foreground font-normal">×</span>
                  <span>Bilibili</span>
                </div>
              </div>

              <div className="space-y-3">
                <Badge
                  variant="outline"
                  className="border-[#fb7299]/35 bg-[#fb7299]/10 text-[#fb7299]"
                >
                  ONE-STEP AUTH
                </Badge>
                <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight leading-tight text-foreground">
                  {isBindingExistingAccount ? '绑定你的' : '连接你的'}
                  <br className="hidden lg:inline" />{' '}
                  <span className="text-[#fb7299]">Bilibili 账户</span>
                </h1>
                <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground max-w-sm">
                  {isBindingExistingAccount
                    ? '发送一条认证弹幕即可将 B 站身份绑定到当前账号，完成后自动返回原页面。'
                    : '发送一条直播间弹幕即可自动登录或创建账号，无需额外设置密码，完成后自动返回。'}
                </p>
              </div>

              <ol className="grid grid-cols-3 lg:grid-cols-1 gap-3 lg:gap-4 p-0 m-0 list-none">
                {STEPS.map((step, index) => {
                  const isActive = stepIndex === index
                  const isComplete = stepIndex > index
                  return (
                    <li
                      key={step.title}
                      className="flex items-start gap-3"
                    >
                      <span
                        className={`flex-center size-7 lg:size-8 shrink-0 rounded-full border text-xs font-bold transition-colors ${
                          isActive
                            ? 'bg-[#fb7299] border-[#fb7299] text-white'
                            : isComplete
                              ? 'bg-[#00aeec]/12 border-[#00aeec]/50 text-[#00aeec]'
                              : 'bg-card border-border text-muted-foreground'
                        }`}
                      >
                        {isComplete ? <CheckCircle2 className="size-4" /> : index + 1}
                      </span>
                      <div className="flex flex-col min-w-0 pt-0.5">
                        <strong
                          className={`text-xs sm:text-sm font-semibold ${
                            isActive
                              ? 'text-[#fb7299]'
                              : isComplete
                                ? 'text-[#00aeec]'
                                : 'text-foreground'
                          }`}
                        >
                          {step.title}
                        </strong>
                        <span className="hidden lg:inline text-xs text-muted-foreground mt-0.5">
                          {step.detail}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div className="flex items-start gap-2.5 pt-5 border-t border-border/70">
              <ShieldCheck className="size-4 shrink-0 mt-0.5 text-[#00aeec]" />
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-foreground">无需 B 站密码或 Cookie</div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  认证码仅用于确认 B 站账号归属，登录密码与邮箱可在日后按需补充。
                </p>
              </div>
            </div>
          </section>

          {/* 右侧认证交互区 */}
          <section className="flex-center p-7 sm:p-12 bg-card/60">
            {effectivePhase === 'ready' ? (
              <div className="w-full max-w-md space-y-6">
                <div className="space-y-3">
                  <div className="flex-center size-12 rounded-xl bg-[#fb7299]/12 text-[#fb7299]">
                    <KeyRound className="size-6" />
                  </div>
                  <div className="text-xs font-bold text-[#fb7299]">准备认证</div>
                  <h2 className="text-2xl font-bold text-foreground">
                    {isBindingExistingAccount ? '绑定到当前站内账号' : '用弹幕一键登录'}
                  </h2>
                  <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                    {isBindingExistingAccount
                      ? `当前已登录「${account?.name}」，发送认证码后会自动绑定你的 Bilibili 身份。`
                      : '开始后会生成一个限时有效的一次性认证码，用你的 B 站账号发送弹幕后自动登录。'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
                    <Clock className="size-4 shrink-0 text-[#00aeec]" />
                    <span>约 30 秒完成</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
                    <Radio className="size-4 shrink-0 text-[#00aeec]" />
                    <span>发一条弹幕即自动跳转</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Button
                    size="lg"
                    className="w-full bg-[#fb7299] hover:bg-[#fb7299]/90 text-white"
                    disabled={isStarting}
                    onClick={() => void handleStartVerify()}
                  >
                    <span>{isStarting ? '正在生成认证码...' : '开始认证'}</span>
                    <ArrowRight className="size-4" />
                  </Button>

                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={handleSimulateDemo}
                  >
                    <Play className="size-3.5" />
                    <span>演示模式一键模拟完成</span>
                  </Button>

                  {hasCustomRedirect ? (
                    <Button
                      variant="ghost"
                      className="w-full text-muted-foreground"
                      onClick={() => void navigate({ to: redirectTarget as never })}
                    >
                      暂不认证，返回原页面
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : effectivePhase === 'verifying' && startModel ? (
              <div className="w-full max-w-md space-y-5">
                <div className="space-y-2">
                  <StatusBadge
                    tone="info"
                    pulse
                  >
                    正在等待直播间弹幕
                  </StatusBadge>
                  <h2 className="text-2xl font-bold text-foreground">发送这条认证码</h2>
                  <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                    复制认证码，用你的 Bilibili 账号发送到指定直播间，收到后会自动完成登录。
                  </p>
                </div>

                <div className="flex-between py-3 border-y border-border text-xs text-muted-foreground">
                  <span>剩余有效时间</span>
                  <strong className="font-mono text-lg tabular-nums text-foreground">
                    {formatCountdown(timeLeftMs)}
                  </strong>
                </div>

                <div className="flex-between gap-3 rounded-lg border border-[#fb7299]/30 bg-[#fb7299]/[0.06] px-4 py-4">
                  <span className="font-mono text-2xl font-bold tracking-widest text-foreground truncate">
                    {startModel.code}
                  </span>
                  <CopyButton
                    text={startModel.code}
                    label="复制认证码"
                    toastMessage="已复制认证码"
                  />
                </div>

                <div className="space-y-2.5">
                  <Button
                    size="lg"
                    className="w-full bg-[#00aeec] hover:bg-[#00aeec]/90 text-white"
                    onClick={() =>
                      window.open(
                        `https://live.bilibili.com/${startModel.targetRoomId}`,
                        '_blank',
                        'noopener,noreferrer',
                      )
                    }
                  >
                    <span>前往直播间 ({startModel.targetRoomId}) 发送</span>
                    <ExternalLink className="size-4" />
                  </Button>
                  <div className="flex-between gap-2 text-xs text-muted-foreground">
                    <span>发送后自动确认并跳转，无需手动刷新。</span>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={handleRestart}
                    >
                      取消重来
                    </Button>
                  </div>
                </div>
              </div>
            ) : effectivePhase === 'timeout' ? (
              <div className="w-full max-w-md space-y-5">
                <div className="flex-center size-12 rounded-xl bg-destructive/10 text-destructive">
                  <XCircle className="size-6" />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-destructive">认证已结束</div>
                  <h2 className="text-2xl font-bold text-foreground">本次认证已超时</h2>
                  <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                    一次性认证码已经失效，请重新发起认证。
                  </p>
                </div>
                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleRestart}
                >
                  重新开始
                </Button>
              </div>
            ) : effectivePhase === 'exchanging' ? (
              <div className="w-full max-w-md flex-col-center text-center py-8 gap-3">
                <Spin label="正在完成登录..." />
                <p className="text-xs text-muted-foreground">
                  已确认你的 Bilibili 身份，正在同步账号信息。
                </p>
              </div>
            ) : effectivePhase === 'error' ? (
              <div className="w-full max-w-md space-y-5">
                <div className="flex-center size-12 rounded-xl bg-destructive/10 text-destructive">
                  <AlertTriangle className="size-6" />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-destructive">无法完成连接</div>
                  <h2 className="text-2xl font-bold text-foreground">账号绑定存在冲突</h2>
                </div>
                <Alert variant="destructive">
                  <AlertTitle className="text-xs">错误详情</AlertTitle>
                  <AlertDescription className="text-xs">{exchangeError}</AlertDescription>
                </Alert>
                <div className="space-y-2">
                  {account ? (
                    <Button
                      size="lg"
                      variant="destructive"
                      className="w-full"
                      onClick={handleSwitchAndLogout}
                    >
                      <LogOut className="size-4" />
                      <span>退出当前账号并重新认证</span>
                    </Button>
                  ) : null}
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full"
                    onClick={handleRestart}
                  >
                    重新发起认证
                  </Button>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-md space-y-5">
                <div className="flex-center size-12 rounded-xl bg-emerald-500/12 text-emerald-500">
                  <CheckCircle2 className="size-6" />
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    身份已连接
                  </div>
                  <h2 className="text-2xl font-bold text-foreground">
                    {completedAction ? '已完成登录' : '当前账号已绑定 Bilibili'}
                  </h2>
                  <p className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                    已连接 <strong className="text-foreground">{boundName}</strong>
                    {boundUid ? <span className="font-mono ml-1">(UID {boundUid})</span> : null}
                    ，可在观众中心查看跨频道积分、兑换订单与历史点歌记录。
                  </p>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Button
                    size="lg"
                    variant="brand"
                    className="w-full"
                    onClick={() => void navigate({ to: redirectTarget as never })}
                  >
                    <span>{hasCustomRedirect ? '返回原页面' : '进入观众个人中心'}</span>
                    <ArrowRight className="size-4" />
                  </Button>

                  <Popconfirm
                    title="切换其他 Bilibili 账号？"
                    description="这会退出当前登录状态，之后可用另一个 B 站账号发送弹幕重新认证。"
                    confirmText="退出并切换"
                    onConfirm={handleSwitchAndLogout}
                  >
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-full"
                    >
                      切换其他账号
                    </Button>
                  </Popconfirm>
                </div>
              </div>
            )}
          </section>
        </SurfaceCard>
      </div>
    </div>
  )
}
