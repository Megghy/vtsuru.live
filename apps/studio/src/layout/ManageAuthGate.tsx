import { useLocation, useNavigate } from '@tanstack/react-router'
import {
  Badge,
  Button,
  CaptchaWidget,
  FormField,
  Input,
  Separator,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
  VtsuruLogo,
} from '@vtsuru/ui'
import { LogIn, Sparkles, UserCheck, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { loginWithPassword, registerAccount } from '../auth/account'
import { useStudioIsDark } from '../auth/theme'
import { useAccount } from '../auth/useAccount'

export function ManageAuthGate() {
  const navigate = useNavigate()
  const href = useLocation({ select: (location) => location.href })
  const { enterDemoMode, refreshAccount } = useAccount()
  const isDark = useStudioIsDark()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0)

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !password) {
      toast.warning('请输入账号与密码')
      return
    }
    setSubmitting(true)
    try {
      await loginWithPassword(name.trim(), password)
      await refreshAccount()
      toast.success('登录成功')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '登录失败，请检查账号或密码')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || password.length < 6) {
      toast.warning('请填写完整信息，密码至少 6 位')
      return
    }
    if (!captchaToken) {
      toast.warning('请完成人机验证')
      return
    }
    setSubmitting(true)
    try {
      await registerAccount({ name: name.trim(), email: email.trim(), password }, captchaToken)
      await refreshAccount()
      toast.success('注册成功，请查收邮箱验证链接')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '注册失败')
    } finally {
      setSubmitting(false)
      setCaptchaToken('')
      setCaptchaResetSignal((value) => value + 1)
    }
  }

  return (
    <div
      data-scope="manage"
      className="relative min-h-screen flex-center bg-background px-4 py-10 overflow-hidden"
    >
      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex-center size-12 rounded-2xl bg-brand-soft ring-1 ring-brand/25 shadow-[var(--shadow-1)]">
            <VtsuruLogo className="size-7" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-foreground">VTSURU CENTER</span>
            <Badge
              variant="brand"
              size="xs"
            >
              工作台
            </Badge>
          </div>
          <h1 className="text-lg font-semibold text-foreground">登录主播与观众工作台</h1>
          <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
            使用站内账号或 B 站弹幕快捷认证进入管理后台与互动中心
          </p>
        </div>

        <SurfaceCard className="p-5 sm:p-6 rounded-xl shadow-[var(--shadow-2)]">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              if (value === 'login' || value === 'register') {
                setTab(value)
                setCaptchaToken('')
              }
            }}
          >
            <TabsList className="w-full grid grid-cols-2 mb-4">
              <TabsTrigger value="login">账号登录</TabsTrigger>
              <TabsTrigger value="register">注册账号</TabsTrigger>
            </TabsList>

            <TabsContent value="login">
              <form
                className="space-y-3"
                onSubmit={(e) => void handleLogin(e)}
              >
                <FormField
                  label="用户名 / 邮箱"
                  required
                >
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="输入用户名或绑定邮箱"
                    autoComplete="username"
                  />
                </FormField>
                <FormField
                  label="密码"
                  required
                >
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="输入登录密码"
                    autoComplete="current-password"
                  />
                </FormField>
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={submitting}
                >
                  <LogIn className="size-3.5" />
                  {submitting ? '正在登录...' : '登录工作台'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form
                className="space-y-3"
                onSubmit={(e) => void handleRegister(e)}
              >
                <FormField
                  label="用户名"
                  required
                >
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="用于公开主页路径 /@用户名"
                    autoComplete="username"
                  />
                </FormField>
                <FormField
                  label="邮箱"
                  required
                >
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="用于接收验证与通知邮件"
                    autoComplete="email"
                  />
                </FormField>
                <FormField
                  label="密码"
                  required
                  description="至少 6 位字符"
                >
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="设置登录密码"
                    autoComplete="new-password"
                  />
                </FormField>
                <CaptchaWidget
                  token={captchaToken}
                  onTokenChange={setCaptchaToken}
                  isDark={isDark}
                  resetSignal={captchaResetSignal}
                />
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={submitting || !captchaToken}
                >
                  <UserPlus className="size-3.5" />
                  {submitting ? '正在创建...' : '创建账号'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <Separator className="my-4" />

          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => void navigate({ to: '/bili-auth', search: { redirect: href } })}
            >
              <UserCheck className="size-3.5" />
              使用 B 站弹幕快捷认证
            </Button>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => {
                enterDemoMode()
                toast.info('已进入本地演示模式，所有配置更改仅保存在当前会话')
              }}
            >
              <Sparkles className="size-3.5 text-brand" />
              使用演示账号体验工作台
            </Button>
          </div>
        </SurfaceCard>

        <div className="flex-center gap-3 text-xs text-muted-foreground">
          <Button
            variant="link"
            onClick={() => void navigate({ to: '/' })}
          >
            返回首页
          </Button>
          <Button
            variant="link"
            onClick={() => void navigate({ to: '/docs' })}
          >
            查阅使用文档
          </Button>
        </div>
      </div>
    </div>
  )
}
