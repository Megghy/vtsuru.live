import { getDefaultAuthSession } from '@vtsuru/api'
import type {
  ChangePasswordRequest,
  PostApiAccountResetEmailCodeParams,
  PostApiAccountResetEmailParams,
} from '@vtsuru/api/generated'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  confirm,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  toast,
} from '@vtsuru/ui'
import { KeyRound, LogOut, Mail, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioPost } from '../../../auth/account'

export function SecurityTab({
  email,
  isEmailVerified,
  hasPassword,
  isDemoMode,
  onEmailUpdated,
  onPasswordUpdated,
  onLogout,
}: {
  email: string
  isEmailVerified: boolean
  hasPassword: boolean
  isDemoMode: boolean
  onEmailUpdated: (nextEmail: string) => void
  onPasswordUpdated: () => void
  onLogout: () => void
}) {
  const [emailModalOpen, setEmailModalOpen] = useState(false)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)

  const [newEmail, setNewEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [sendingCode, setSendingCode] = useState(false)
  const [countdown, setCountdown] = useState(0)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [countdown])

  const emailActionLabel = email ? '更换邮箱' : '绑定邮箱'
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
        isDemoMode ? '演示模式：验证码已模拟发送（任意输入 6 位即可）' : '验证码已发送，请查收邮件',
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发送验证码失败')
    } finally {
      setSendingCode(false)
    }
  }

  const handleSaveEmail = async () => {
    const trimmedEmail = newEmail.trim()
    const trimmedCode = emailCode.trim()
    if (!trimmedEmail || !trimmedCode) {
      toast.warning('请完整填写邮箱地址与验证码')
      return
    }
    setSaving(true)
    try {
      if (!isDemoMode) {
        await studioPost('/api/account/reset-email', undefined, {
          params: {
            email: trimmedEmail,
            code: trimmedCode,
          } satisfies PostApiAccountResetEmailParams,
        })
      }
      onEmailUpdated(trimmedEmail)
      setEmailModalOpen(false)
      setNewEmail('')
      setEmailCode('')
      toast.success('邮箱绑定已更新')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '绑定邮箱失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSavePassword = async () => {
    if (hasPassword && !oldPassword) {
      toast.warning('请输入当前旧密码')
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
    setSaving(true)
    try {
      if (!isDemoMode) {
        const nextCookie = await studioPost<string>('/api/account/change-password', {
          oldPassword: hasPassword ? oldPassword : '',
          password: newPassword,
        } satisfies ChangePasswordRequest)
        if (typeof nextCookie === 'string' && nextCookie) {
          getDefaultAuthSession().setToken(nextCookie)
        }
      }
      onPasswordUpdated()
      setPasswordModalOpen(false)
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success(hasPassword ? '登录密码已修改' : '登录密码已设置')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setSaving(false)
    }
  }

  const handleLogoutClick = async () => {
    const ok = await confirm({
      title: '确定退出当前账号？',
      description: '退出后需重新验证身份才能访问主播工作台。',
      confirmText: '确认退出',
      destructive: true,
    })
    if (ok) onLogout()
  }

  return (
    <>
      <Card>
        <CardHeader className="p-4 pb-2 flex-row items-center justify-between space-y-0">
          <div className="space-y-0.5">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-brand" />
              站内账号安全
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              管理用于登录验证、通知推送与找回账号的凭据
            </p>
          </div>
          <Button
            size="xs"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => void handleLogoutClick()}
          >
            <LogOut />
            退出登录
          </Button>
        </CardHeader>

        <CardContent className="p-4 pt-2 space-y-2.5">
          <div className="flex-between flex-wrap gap-3 rounded-lg border border-border/70 bg-muted/25 p-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-8 rounded-md bg-brand-soft text-brand flex-center shrink-0">
                <Mail className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-foreground">绑定邮箱</div>
                <div className="text-xs text-muted-foreground truncate">
                  {email || '尚未绑定邮箱，绑定后可接收提问与兑换通知'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={isEmailVerified ? 'success' : email ? 'warning' : 'outline'}>
                {isEmailVerified ? '已验证' : email ? '待验证' : '未绑定'}
              </Badge>
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setNewEmail(email)
                  setEmailCode('')
                  setEmailModalOpen(true)
                }}
              >
                {emailActionLabel}
              </Button>
            </div>
          </div>

          <div className="flex-between flex-wrap gap-3 rounded-lg border border-border/70 bg-muted/25 p-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-8 rounded-md bg-brand-soft text-brand flex-center shrink-0">
                <KeyRound className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-foreground">登录密码</div>
                <div className="text-xs text-muted-foreground">
                  {hasPassword
                    ? '已设置登录密码，建议定期更换以降低账号风险'
                    : '当前为快捷登录账号，可按需设置密码用于账密登录'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={hasPassword ? 'secondary' : 'outline'}>
                {hasPassword ? '已设置' : '未设置'}
              </Badge>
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
        </CardContent>
      </Card>

      <Dialog
        open={emailModalOpen}
        onOpenChange={setEmailModalOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{emailActionLabel}</DialogTitle>
            <DialogDescription>输入邮箱地址获取 6 位验证码以完成绑定验证。</DialogDescription>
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
                  placeholder="输入邮件中的验证码"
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
              disabled={saving}
              onClick={() => void handleSaveEmail()}
            >
              {saving ? '提交中...' : `确认${emailActionLabel}`}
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
            <DialogTitle>{hasPassword ? '修改登录密码' : '设置登录密码'}</DialogTitle>
            <DialogDescription>
              {hasPassword
                ? '验证当前密码后即可更新为新密码（6–64 位，建议包含字母与数字）。'
                : '设置密码后可使用用户名或绑定 B 站 UID 加密码直接登录。'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            {hasPassword ? (
              <FormField label="当前旧密码">
                <Input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="请输入当前旧密码"
                />
              </FormField>
            ) : null}
            <FormField label="新密码">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="6-64 位，包含字母和数字"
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
              disabled={saving}
              onClick={() => void handleSavePassword()}
            >
              {saving ? '提交中...' : `确认${hasPassword ? '修改' : '设置'}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
