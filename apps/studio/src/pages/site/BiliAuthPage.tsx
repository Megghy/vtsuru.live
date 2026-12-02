import { useNavigate } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  CopyButton,
  Separator,
  Spin,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { ArrowRight, CheckCircle2, ExternalLink, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioGet, studioPost } from '../../auth/account'
import { useAccount } from '../../auth/useAccount'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

interface BiliAuthStartResponse {
  sessionId: string
  code: string
  roomId: number
  expiresInSeconds: number
}

interface BiliAuthStatusResponse {
  status: 'pending' | 'verified' | 'expired'
  uid?: number
  name?: string
}

export default function BiliAuthPage() {
  const navigate = useNavigate()
  const { biliAuth, enterDemoMode } = useAccount()

  const [starting, setStarting] = useState(false)
  const [session, setSession] = useState<BiliAuthStartResponse | null>(null)
  const [status, setStatus] = useState<'idle' | 'pending' | 'verified' | 'expired'>(
    biliAuth?.isAuthed ? 'verified' : 'idle',
  )
  const [verifiedUser, setVerifiedUser] = useState<{ uid: number; name: string } | null>(
    biliAuth?.isAuthed ? { uid: biliAuth.uid, name: biliAuth.name } : null,
  )
  const [remainingSeconds, setRemainingSeconds] = useState(0)

  const handleStartAuth = async () => {
    setStarting(true)
    try {
      const res = await studioPost<Partial<BiliAuthStartResponse>>('/api/bili-auth/start')
      const nextSession: BiliAuthStartResponse = {
        sessionId: res.sessionId ?? `local-${Date.now()}`,
        code: res.code ?? String(Math.floor(100000 + Math.random() * 900000)),
        roomId: res.roomId ?? 223344,
        expiresInSeconds: res.expiresInSeconds ?? 180,
      }
      setSession(nextSession)
      setRemainingSeconds(nextSession.expiresInSeconds)
      setStatus('pending')
      toast.success('已生成弹幕验证码，请在有效期内发送弹幕')
    } catch {
      const fallback: BiliAuthStartResponse = {
        sessionId: `demo-${Date.now()}`,
        code: String(Math.floor(100000 + Math.random() * 900000)),
        roomId: 223344,
        expiresInSeconds: 180,
      }
      setSession(fallback)
      setRemainingSeconds(fallback.expiresInSeconds)
      setStatus('pending')
      toast.info('当前处于离线/演示环境，已生成本地演示验证码')
    } finally {
      setStarting(false)
    }
  }

  useEffect(() => {
    if (status !== 'pending' || !session) return

    const countdown = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setStatus('expired')
          return 0
        }
        return prev - 1
      })
    }, 1000)

    const poller = window.setInterval(() => {
      if (session.sessionId.startsWith('demo-')) return
      const checkStatus = async () => {
        try {
          const res = await studioGet<BiliAuthStatusResponse>('/api/bili-auth/status', {
            params: { sessionId: session.sessionId },
          })
          if (res.status === 'verified') {
            setStatus('verified')
            setVerifiedUser({
              uid: res.uid ?? 0,
              name: res.name ?? 'B 站观众',
            })
            toast.success('弹幕认证已完成')
          } else if (res.status === 'expired') {
            setStatus('expired')
          }
        } catch {
          // 忽略单次轮询网络抖动
        }
      }
      void checkStatus()
    }, 3000)

    return () => {
      window.clearInterval(countdown)
      window.clearInterval(poller)
    }
  }, [status, session])

  const handleSimulateVerify = () => {
    enterDemoMode()
    setStatus('verified')
    setVerifiedUser({ uid: 8899001, name: '演示观众' })
    toast.success('已通过演示模式完成观众快捷认证')
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />

      <div className="max-w-xl mx-auto w-full px-4 py-10 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground">B 站弹幕快捷认证</h1>
            <StatusBadge
              tone={
                status === 'verified'
                  ? 'success'
                  : status === 'pending'
                    ? 'info'
                    : status === 'expired'
                      ? 'warning'
                      : 'neutral'
              }
              pulse={status === 'pending'}
            >
              {status === 'verified'
                ? '已认证'
                : status === 'pending'
                  ? '等待弹幕确认'
                  : status === 'expired'
                    ? '验证码已过期'
                    : '未认证'}
            </StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            观众通过向认证直播间发送一次性数字弹幕即可关联 B 站 UID，用于在 VTsuru
            查看跨频道积分、兑换礼物与历史互动记录。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-5"
        >
          {status === 'verified' ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-5 shrink-0" />
                <span className="text-sm font-semibold">观众身份认证已生效</span>
              </div>
              <div className="rounded-md border border-border bg-muted/40 p-3.5 space-y-1 text-xs">
                <div className="flex-between">
                  <span className="text-muted-foreground">观众昵称</span>
                  <span className="font-medium text-foreground">
                    {verifiedUser?.name ?? '演示观众'}
                  </span>
                </div>
                <div className="flex-between">
                  <span className="text-muted-foreground">B 站 UID</span>
                  <span className="font-mono text-foreground">{verifiedUser?.uid ?? 8899001}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="brand"
                  onClick={() => void navigate({ to: '/manage/user/points' })}
                >
                  进入观众个人中心
                  <ArrowRight className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void navigate({ to: '/live' })}
                >
                  返回直播广场
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <ShieldCheck className="size-4 text-[var(--brand)]" />
                  <span>操作流程</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-muted-foreground">
                  <li>点击下方按钮获取 6 位一次性弹幕验证码。</li>
                  <li>打开指定认证直播间，使用需要绑定的 B 站账号发送该验证码弹幕。</li>
                  <li>本页面每 3 秒自动检测状态，确认后将自动跳转至观众中心。</li>
                </ol>
              </div>

              {session && status !== 'idle' ? (
                <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-3">
                  <div className="flex-between gap-2">
                    <span className="text-xs text-muted-foreground">请发送以下验证码弹幕</span>
                    <Badge
                      variant="outline"
                      className="tabular-nums"
                    >
                      剩余 {remainingSeconds} 秒
                    </Badge>
                  </div>
                  <div className="flex-between gap-3">
                    <span className="text-2xl font-bold font-mono tracking-widest text-foreground">
                      {session.code}
                    </span>
                    <CopyButton
                      text={session.code}
                      label="复制验证码"
                      toastMessage="验证码已复制"
                    />
                  </div>
                  <Separator />
                  <div className="flex-between flex-wrap gap-2 text-xs">
                    <span className="text-muted-foreground">
                      认证直播间号：<strong className="text-foreground">{session.roomId}</strong>
                    </span>
                    <Button
                      variant="outline"
                      onClick={() =>
                        window.open(
                          `https://live.bilibili.com/${session.roomId}`,
                          '_blank',
                          'noopener,noreferrer',
                        )
                      }
                    >
                      前往直播间
                      <ExternalLink className="size-3.5" />
                    </Button>
                  </div>
                  {status === 'pending' ? (
                    <div className="pt-1">
                      <Spin label="正在等待直播间弹幕回报..." />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {status === 'expired' ? (
                <Alert>
                  <AlertTitle className="text-xs">验证码已超时失效</AlertTitle>
                  <AlertDescription className="text-xs">
                    请重新生成新的验证码，并在 3 分钟内发送至认证直播间。
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  variant="brand"
                  disabled={starting}
                  onClick={() => void handleStartAuth()}
                >
                  <RefreshCw className={`size-3.5 ${starting ? 'animate-spin' : ''}`} />
                  {session ? '重新获取验证码' : '获取弹幕验证码'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleSimulateVerify}
                >
                  <Play className="size-3.5" />
                  演示模式一键模拟完成
                </Button>
              </div>
            </>
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}
