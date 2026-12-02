import { useNavigate } from '@tanstack/react-router'
import {
  Button,
  FormField,
  Input,
  Separator,
  SurfaceCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@vtsuru/ui'
import { LogIn, ShieldCheck, Sparkles, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { loginWithPassword, registerAccount } from '../auth/account'
import { useAccount } from '../auth/useAccount'

export function ManageAuthGate() {
  const navigate = useNavigate()
  const { enterDemoMode, refreshAccount } = useAccount()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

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
    setSubmitting(true)
    try {
      await registerAccount({ name: name.trim(), email: email.trim(), password })
      await refreshAccount()
      toast.success('注册成功，请查收邮箱验证链接')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '注册失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
            <ShieldCheck className="size-3.5 text-[var(--brand)]" />
            <span>VTsuru 工作台</span>
          </div>
          <h1 className="text-lg font-semibold text-foreground">登录主播与观众工作台</h1>
          <p className="text-xs text-muted-foreground">
            使用站内账号或 B 站弹幕快捷认证进入管理后台与互动中心
          </p>
        </div>

        <SurfaceCard className="p-5">
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as 'login' | 'register')}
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
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={submitting}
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
              onClick={() => void navigate({ to: '/bili-auth' })}
            >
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
              <Sparkles className="size-3.5" />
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
