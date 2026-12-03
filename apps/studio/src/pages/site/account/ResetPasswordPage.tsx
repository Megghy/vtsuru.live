import { useNavigate } from '@tanstack/react-router'
import { unwrapOk } from '@vtsuru/api'
import {
  postApiAccountResetPassword,
  postApiAccountVerifyResetPassword,
} from '@vtsuru/api/generated/account'
import {
  Alert,
  AlertDescription,
  Button,
  CaptchaWidget,
  FormField,
  Input,
  Separator,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import { CheckCircle2, KeyRound, MailCheck } from 'lucide-react'
import { useState } from 'react'

import { withAsParam } from '../../../auth/account'
import { useStudioIsDark } from '../../../auth/theme'
import { PublicSiteHeader } from '../../../layout/PublicSiteHeader'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const isDark = useStudioIsDark()
  const initialKey =
    typeof window !== 'undefined'
      ? (
          new URLSearchParams(window.location.search).get('key') ??
          new URLSearchParams(window.location.search).get('token') ??
          ''
        ).trim()
      : ''

  const [email, setEmail] = useState('')
  const [resetKey, setResetKey] = useState(initialKey)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [emailSent, setEmailSent] = useState(false)
  const [done, setDone] = useState(false)

  const handleRequestEmail = async () => {
    const trimmed = email.trim()
    if (!trimmed) {
      toast.warning('请先填写注册邮箱')
      return
    }
    if (!captchaToken) return
    setSendingEmail(true)
    try {
      unwrapOk(
        await postApiAccountResetPassword(
          { email: trimmed },
          withAsParam({ headers: { Turnstile: captchaToken } }),
        ),
      )
      setEmailSent(true)
      toast.success('重置邮件已发送，请查收邮箱中的重置链接')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发送失败，请确认邮箱地址是否正确')
    } finally {
      setSendingEmail(false)
      setCaptchaToken('')
      setCaptchaResetSignal((value) => value + 1)
    }
  }

  const handleSubmitReset = async () => {
    const key = resetKey.trim()
    if (!key) {
      toast.error('链接无效：缺少重置 key')
      return
    }
    if (newPassword.length < 6) {
      toast.warning('新密码长度至少为 6 位')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('两次输入的密码不一致')
      return
    }
    setSubmitting(true)
    try {
      unwrapOk(
        await postApiAccountVerifyResetPassword({ key, password: newPassword }, withAsParam()),
      )
      setDone(true)
      toast.success('密码已修改，请使用新密码登录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '修改失败，重置链接可能已过期')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-muted/35 text-foreground">
      <PublicSiteHeader />

      <div className="flex-1 flex-center px-4 py-10">
        <div className="w-full max-w-md space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground">重置账号密码</h1>
            <p className="text-xs text-muted-foreground">
              通过绑定邮箱获取密码重置链接，或直接填入邮件中的重置 Key 设置新密码。
            </p>
          </div>

          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            {done ? (
              <div className="space-y-4 py-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-semibold">
                  <CheckCircle2 className="size-4" />
                  <span>密码已修改</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  现在可以使用新密码登录主播工作台。
                </p>
                <Button
                  variant="brand"
                  className="w-full"
                  onClick={() => void navigate({ to: '/manage' })}
                >
                  前往登录
                </Button>
              </div>
            ) : (
              <>
                {!initialKey ? (
                  <>
                    <FormField
                      label="注册邮箱"
                      description="向绑定的邮箱发送密码重置链接"
                    >
                      <div className="flex gap-2">
                        <Input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          autoComplete="email"
                        />
                        <Button
                          variant="outline"
                          disabled={sendingEmail || !captchaToken}
                          onClick={() => void handleRequestEmail()}
                        >
                          <MailCheck className="size-3.5" />
                          <span>{sendingEmail ? '发送中...' : '发送邮件'}</span>
                        </Button>
                      </div>
                    </FormField>
                    <CaptchaWidget
                      token={captchaToken}
                      onTokenChange={setCaptchaToken}
                      isDark={isDark}
                      resetSignal={captchaResetSignal}
                    />

                    {emailSent ? (
                      <Alert>
                        <AlertDescription className="text-xs">
                          重置邮件已发出，请打开邮件内的链接或将其中的 key 参数粘贴到下方。
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    <Separator />
                  </>
                ) : null}

                <FormField
                  label="重置 Key"
                  required
                  description={
                    initialKey ? '已从验证链接自动读取重置凭证' : '邮件链接中的 key 参数'
                  }
                >
                  <Input
                    value={resetKey}
                    onChange={(e) => setResetKey(e.target.value)}
                    placeholder="粘贴重置链接中的 key"
                  />
                </FormField>

                <FormField
                  label="新密码"
                  required
                  description="至少 6 位字符"
                >
                  <Input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="输入新密码"
                    autoComplete="new-password"
                  />
                </FormField>

                <FormField
                  label="确认新密码"
                  required
                >
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="再次输入新密码"
                    autoComplete="new-password"
                  />
                </FormField>

                <Button
                  variant="brand"
                  className="w-full"
                  disabled={submitting}
                  onClick={() => void handleSubmitReset()}
                >
                  <KeyRound className="size-3.5" />
                  <span>{submitting ? '提交中...' : '修改密码'}</span>
                </Button>
              </>
            )}
          </SurfaceCard>
        </div>
      </div>
    </div>
  )
}
