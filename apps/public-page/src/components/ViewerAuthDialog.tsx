import { type APIRoot, getDefaultApiClient, getDefaultAuthSession, unwrapOk } from '@vtsuru/api'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Spin,
  toast,
} from '@vtsuru/ui'
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LogOut,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { ViewerBiliIdentity } from '../api/types'

interface AuthStartState {
  code: string
  endAt: number
  startAt: number
  targetRoomId: number
}

export interface ViewerAuthDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isDemoFallback: boolean
  viewer: ViewerBiliIdentity | null
  onAuthenticated: () => Promise<void> | void
  onDemoToggle: (enabled: boolean) => void
  onLogout: () => void
}

function generateKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function ViewerAuthDialog({
  open,
  onOpenChange,
  isDemoFallback,
  viewer,
  onAuthenticated,
  onDemoToggle,
  onLogout,
}: ViewerAuthDialogProps) {
  const [startData, setStartData] = useState<AuthStartState | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [isExchanging, setIsExchanging] = useState(false)
  const [remainingMs, setRemainingMs] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const pollTimerRef = useRef<number | null>(null)
  const tickTimerRef = useRef<number | null>(null)

  const clearTimers = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current)
      tickTimerRef.current = null
    }
  }

  useEffect(() => {
    if (!open) clearTimers()
    return clearTimers
  }, [open])

  const completeExchange = async (key: string) => {
    clearTimers()
    setIsExchanging(true)
    setErrorMsg('')
    try {
      const resp = await getDefaultApiClient().request<APIRoot<{ token?: string }>>(
        '/api/account/bili-auth/exchange',
        {
          method: 'POST',
          body: { key },
        },
      )
      const data = unwrapOk(resp, '认证交换凭据失败')
      if (!data?.token) {
        throw new Error('未能获取有效登录凭据')
      }
      getDefaultAuthSession().setToken(data.token)
      toast.success('B站账号认证成功')
      setStartData(null)
      await onAuthenticated()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '认证失败，请重试')
    } finally {
      setIsExchanging(false)
    }
  }

  const startPolling = (key: string, endAt: number) => {
    clearTimers()
    setRemainingMs(Math.max(0, endAt - Date.now()))
    tickTimerRef.current = window.setInterval(() => {
      const left = Math.max(0, endAt - Date.now())
      setRemainingMs(left)
      if (left <= 0) {
        clearTimers()
        setTimedOut(true)
      }
    }, 1000)

    pollTimerRef.current = window.setInterval(() => {
      void getDefaultApiClient()
        .request<APIRoot<AuthStartState>>('/api/bili-auth/status', {
          params: { key },
        })
        .then((res) => {
          if (res.code === 200) {
            void completeExchange(key)
          } else if (res.code === 400) {
            clearTimers()
            setTimedOut(true)
          }
        })
        .catch(() => {
          // ignore transient poll failures
        })
    }, 2500)
  }

  const handleStartAuth = async () => {
    const key = generateKey()
    setIsStarting(true)
    setTimedOut(false)
    setErrorMsg('')
    try {
      const resp = await getDefaultApiClient().request<APIRoot<AuthStartState>>(
        '/api/bili-auth/start',
        {
          method: 'POST',
          params: { key },
        },
      )
      const data = unwrapOk(resp, '无法发起认证流程')
      setStartData(data)
      startPolling(key, data.endAt)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '发起认证失败')
    } finally {
      setIsStarting(false)
    }
  }

  const targetRoomUrl = startData?.targetRoomId
    ? `https://live.bilibili.com/${startData.targetRoomId}`
    : ''

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            <span>观众身份认证</span>
          </DialogTitle>
          <DialogDescription>
            {isDemoFallback
              ? '当前处于演示模式，可一键切换模拟 B站观众身份体验点歌、积分兑换、签到打卡与排队交互。'
              : '发送一条一次性弹幕即可验证 B站账号归属，解锁网页点歌、每日签到、积分兑换与排队功能。'}
          </DialogDescription>
        </DialogHeader>

        {viewer ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius)] border border-border bg-muted/40 p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar className="size-9 shrink-0 border border-border">
                  {viewer.face && (
                    <AvatarImage
                      src={viewer.face}
                      alt={viewer.name}
                    />
                  )}
                  <AvatarFallback>{viewer.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {viewer.name}
                    </span>
                    <Badge variant="default">已认证</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    UID {viewer.userId}
                  </div>
                </div>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  onLogout()
                  onOpenChange(false)
                }}
              >
                <LogOut className="size-3.5" />
                <span>退出认证</span>
              </Button>
            </div>
          </div>
        ) : isDemoFallback ? (
          <div className="space-y-3">
            <div className="rounded-[var(--radius)] border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              演示模式将使用「星尘观测员 (UID 90001)」身份，拥有 2850
              演示积分，支持完整体验所有写操作。
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button onClick={() => onDemoToggle(true)}>
                <Sparkles className="size-3.5" />
                <span>一键体验观众登录</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {errorMsg && (
              <div className="rounded-[var(--radius)] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}

            {isExchanging ? (
              <div className="flex-center py-6">
                <Spin label="正在同步账号凭据..." />
              </div>
            ) : !startData ? (
              <div className="space-y-3">
                <div className="rounded-[var(--radius)] border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                  点击下方按钮生成一次性弹幕认证码，前往指定直播间发送该弹幕后即可自动完成登录。
                </div>
                <Button
                  className="w-full"
                  disabled={isStarting}
                  onClick={() => void handleStartAuth()}
                >
                  <KeyRound className="size-3.5" />
                  <span>{isStarting ? '正在生成认证码...' : '获取弹幕认证码'}</span>
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-[var(--radius)] border border-primary/40 bg-primary/8 p-3.5 text-center">
                  <div className="text-[11px] text-muted-foreground">
                    请在直播间发送以下认证弹幕
                  </div>
                  <div className="mt-1.5 font-mono text-lg font-bold tracking-wider text-primary select-all">
                    {startData.code}
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <CopyButton
                      text={startData.code}
                      size="xs"
                      label="复制认证码"
                      copiedLabel="已复制"
                      toastMessage={`已复制认证码：${startData.code}`}
                    />
                    {targetRoomUrl && (
                      <a
                        href={targetRoomUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded-[var(--radius)] border border-border bg-card px-2.5 text-xs font-medium text-foreground no-underline hover:bg-muted"
                      >
                        <Radio className="size-3 text-primary" />
                        <span>前往直播间</span>
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-primary" />
                    <span>{timedOut ? '认证码已过期' : '等待弹幕确认中...'}</span>
                  </span>
                  <span className="font-mono tabular-nums">
                    {timedOut ? '00:00' : formatCountdown(remainingMs)}
                  </span>
                </div>

                {timedOut && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => void handleStartAuth()}
                  >
                    重新生成认证码
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
