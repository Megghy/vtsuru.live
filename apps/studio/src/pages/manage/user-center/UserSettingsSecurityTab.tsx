import { useNavigate } from '@tanstack/react-router'
import { getDefaultAuthSession } from '@vtsuru/api'
import type {
  ChangePasswordRequest,
  PostApiAccountResetEmailCodeParams,
  PostApiAccountResetEmailParams,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { KeyRound, LogOut, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioPost } from '../../../auth/account'
import { useAccount } from '../../../auth/useAccount'
import { extractErrorMessage } from './userCenterApi'

export function UserSettingsSecurityTab() {
  const navigate = useNavigate()
  const { account, isDemoMode, refreshAccount, logout, patchLocalAccount } = useAccount()
  const hasStationSession = Boolean(account?.id)

  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [sendingCode, setSendingCode] = useState(false)
  const [countdown, setCountdown] = useState(0)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [securitySaving, setSecuritySaving] = useState(false)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [countdown])

  const boundEmail = account?.bindEmail || account?.email || ''
  const hasPassword = account?.hasPassword !== false
  const emailActionLabel = boundEmail ? '修改邮箱' : '绑定邮箱'
  const passwordActionLabel = hasPassword ? '修改密码' : '设置密码'

  const handleSendEmailCode = async () => {
    const trimmed = newEmail.trim()
    if (!trimmed || !trimmed.includes('@')) {
      toast.warning('请输入有效的邮箱地址')
      return
    }
    setSendingCode(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/reset-email/code', undefined, {
          params: { email: trimmed } satisfies PostApiAccountResetEmailCodeParams,
        })
      }
      setCountdown(60)
      toast.success(
        isDemoMode
          ? '演示模式：验证码已模拟发送（任意输入验证码即可）'
          : '验证码已发送，请检查邮箱',
      )
    } catch (err) {
      toast.error(`发送失败：${extractErrorMessage(err)}`)
    } finally {
      setSendingCode(false)
    }
  }

  const handleSaveEmail = async () => {
    const trimmedEmail = newEmail.trim()
    const trimmedCode = emailCode.trim()
    if (!trimmedEmail || !trimmedCode) {
      toast.warning('请填写邮箱和验证码')
      return
    }
    setSecuritySaving(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/reset-email', undefined, {
          params: {
            email: trimmedEmail,
            code: trimmedCode,
          } satisfies PostApiAccountResetEmailParams,
        })
        await refreshAccount()
      } else {
        patchLocalAccount({
          email: trimmedEmail,
          bindEmail: trimmedEmail,
          isEmailVerified: true,
        })
      }
      setEmailModalOpen(false)
      setNewEmail('')
      setEmailCode('')
      toast.success('邮箱已绑定')
    } catch (err) {
      toast.error(`绑定失败：${extractErrorMessage(err)}`)
    } finally {
      setSecuritySaving(false)
    }
  }

  const handleSavePassword = async () => {
    if (hasPassword && !oldPassword) {
      toast.warning('请填写当前旧密码')
      return
    }
    if (!newPassword || newPassword.length < 6) {
      toast.warning('新密码长度至少为 6 位')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.warning('两次输入的新密码不一致')
      return
    }
    setSecuritySaving(true)
    try {
      if (!isDemoMode) {
        const nextToken = await studioPost<string>('/api/account/change-password', {
          oldPassword: hasPassword ? oldPassword : '',
          password: newPassword,
        } satisfies ChangePasswordRequest)
        if (typeof nextToken === 'string' && nextToken) {
          getDefaultAuthSession().setToken(nextToken)
        }
        await refreshAccount()
      } else {
        patchLocalAccount({ hasPassword: true })
      }
      setPasswordModalOpen(false)
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success(hasPassword ? '密码已修改' : '登录密码已设置')
    } catch (err) {
      toast.error(`${hasPassword ? '修改' : '设置'}失败：${extractErrorMessage(err)}`)
    } finally {
      setSecuritySaving(false)
    }
  }

  const handleLogoutClick = async () => {
    const ok = await confirm({
      title: '确定退出当前账号？',
      description: '退出后需要重新登录才能访问站内账号功能。',
      confirmText: '确认退出',
      destructive: true,
    })
    if (ok) logout()
  }

  if (!hasStationSession && !isDemoMode) {
    return (
      <SurfaceCard
        padding="lg"
        className="text-center space-y-3"
      >
        <div className="text-sm font-semibold text-foreground">当前未登录 VTsuru 站内账号</div>
        <p className="text-xs text-muted-foreground">
          完成 B 站弹幕一键登录或注册站内账号后，可在此绑定邮箱、设置登录密码或管理账号安全。
        </p>
        <div className="flex justify-center gap-2">
          <Button
            variant="brand"
            onClick={() => void navigate({ to: '/bili-auth' })}
          >
            B 站弹幕一键升级
          </Button>
          <Button
            variant="outline"
            onClick={() => void navigate({ to: '/login' })}
          >
            前往登录
          </Button>
        </div>
      </SurfaceCard>
    )
  }

  return (
    <>
      <SurfaceCard
        padding="md"
        className="space-y-4"
      >
        <div className="flex-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h2 className="text-sm font-semibold text-foreground">站内账号安全</h2>
            <span className="text-xs text-muted-foreground">
              管理用于登录验证、通知推送与找回账号的凭据
            </span>
          </div>
          <Button
            size="xs"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => void handleLogoutClick()}
          >
            <LogOut className="size-3.5" />
            退出登录
          </Button>
        </div>

        <div className="grid gap-2.5">
          <div className="flex-between flex-wrap gap-3 p-3 rounded-lg border border-border/70 bg-muted/25">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-8 rounded-md bg-brand-soft text-brand flex-center shrink-0">
                <Mail className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-foreground">绑定邮箱</div>
                <div className="text-xs text-muted-foreground truncate">
                  {boundEmail || '尚未绑定邮箱，绑定后可用于找回账号与接收通知'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <StatusBadge
                tone={account?.isEmailVerified ? 'success' : boundEmail ? 'warning' : 'neutral'}
              >
                {account?.isEmailVerified ? '已验证' : boundEmail ? '待验证' : '未绑定'}
              </StatusBadge>
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setNewEmail(boundEmail)
                  setEmailCode('')
                  setEmailModalOpen(true)
                }}
              >
                {emailActionLabel}
              </Button>
            </div>
          </div>

          <div className="flex-between flex-wrap gap-3 p-3 rounded-lg border border-border/70 bg-muted/25">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-8 rounded-md bg-brand-soft text-brand flex-center shrink-0">
                <KeyRound className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-foreground">登录密码</div>
                <div className="text-xs text-muted-foreground">
                  {hasPassword
                    ? '定期更新密码可以降低账号风险'
                    : '当前为快捷登录账号，可按需设置密码用于账密登录'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!hasPassword ? <Badge variant="outline">未设置</Badge> : null}
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setOldPassword('')
                  setNewPassword('')
                  setConfirmPassword('')
                  setPasswordModalOpen(true)
                }}
              >
                {passwordActionLabel}
              </Button>
            </div>
          </div>
        </div>
      </SurfaceCard>

      <Dialog
        open={emailModalOpen}
        onOpenChange={setEmailModalOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{emailActionLabel}</DialogTitle>
            <DialogDescription>输入邮箱地址获取验证码以完成安全绑定。</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <FormField label="邮箱地址">
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="name@example.com"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendEmailCode()
                }}
              />
            </FormField>
            <FormField label="邮箱验证码">
              <div className="flex items-center gap-2">
                <Input
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value)}
                  placeholder="输入邮箱验证码"
                  className="flex-1 font-mono"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveEmail()
                  }}
                />
                <Button
                  variant="outline"
                  disabled={sendingCode || countdown > 0 || !newEmail.trim()}
                  onClick={() => void handleSendEmailCode()}
                >
                  {countdown > 0 ? `${countdown}s` : sendingCode ? '发送中...' : '发送验证码'}
                </Button>
              </div>
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEmailModalOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={securitySaving}
              onClick={() => void handleSaveEmail()}
            >
              {securitySaving ? '提交中...' : `确认${emailActionLabel}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={passwordModalOpen}
        onOpenChange={setPasswordModalOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{passwordActionLabel}</DialogTitle>
            <DialogDescription>
              {hasPassword
                ? '请输入当前旧密码以及两次新密码（6-64 位，包含字母和数字）。'
                : '设置密码后可使用用户名或 B 站 UID 加密码登录（6-64 位，包含字母和数字）。'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            {hasPassword ? (
              <FormField label="当前旧密码">
                <Input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="当前旧密码"
                />
              </FormField>
            ) : null}
            <FormField label="新密码">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="新密码（6-64 位，包含字母和数字）"
              />
            </FormField>
            <FormField label="确认新密码">
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="再次输入新密码"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSavePassword()
                }}
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPasswordModalOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="brand"
              disabled={securitySaving}
              onClick={() => void handleSavePassword()}
            >
              {securitySaving ? '提交中...' : `确认${hasPassword ? '修改' : '设置'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
