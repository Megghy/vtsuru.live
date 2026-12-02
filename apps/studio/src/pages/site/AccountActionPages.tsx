import { useNavigate } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Spin,
  StatusBadge,
  SurfaceCard,
  Textarea,
  toast,
} from '@vtsuru/ui'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  MailCheck,
  MessageSquarePlus,
  Monitor,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { studioPost } from '../../auth/account'
import { PublicSiteHeader } from '../../layout/PublicSiteHeader'

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const initialToken =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('token')?.trim() ?? '')
      : ''
  const [state, setState] = useState<'verifying' | 'success' | 'error'>(
    initialToken ? 'verifying' : 'error',
  )
  const [message, setMessage] = useState(
    initialToken
      ? '正在核验邮箱激活凭证...'
      : '链接缺少验证 token 参数，请从验证邮件中重新打开完整链接。',
  )

  useEffect(() => {
    if (!initialToken) return
    let active = true
    const run = async () => {
      try {
        await studioPost('/api/account/verify-email', { token: initialToken })
        if (!active) return
        setState('success')
        setMessage('邮箱验证已通过，现在可以登录并启用全部工作台功能。')
      } catch (err: unknown) {
        if (!active) return
        setState('error')
        setMessage(
          err instanceof Error ? err.message : '验证链接已过期或无效，请重新发送验证邮件。',
        )
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [initialToken])

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-lg mx-auto w-full px-4 py-14">
        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          <div className="flex items-center gap-2.5">
            {state === 'verifying' ? (
              <Spin />
            ) : state === 'success' ? (
              <CheckCircle2 className="size-5 text-emerald-500" />
            ) : (
              <ShieldAlert className="size-5 text-destructive" />
            )}
            <h1 className="text-base font-semibold text-foreground">
              {state === 'verifying'
                ? '正在验证邮箱'
                : state === 'success'
                  ? '邮箱验证成功'
                  : '邮箱验证未完成'}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{message}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/manage' })}
            >
              进入工作台
              <ArrowRight className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/' })}
            >
              返回首页
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  const initialToken = params?.get('token')?.trim() ?? ''

  const [email, setEmail] = useState('')
  const [token, setToken] = useState(initialToken)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const handleRequestEmail = async () => {
    if (!email.trim()) {
      toast.warning('请先填写注册邮箱')
      return
    }
    setSubmitting(true)
    try {
      await studioPost('/api/account/request-password-reset', { email: email.trim() })
      toast.success('重置邮件已发送，请查收邮箱中的重置码或链接')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '发送失败，请确认邮箱地址是否正确')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitReset = async () => {
    if (!token.trim()) {
      toast.warning('请填写邮件中的重置令牌')
      return
    }
    if (newPassword.length < 6) {
      toast.warning('新密码长度至少为 6 位')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.warning('两次输入的密码不一致')
      return
    }
    setSubmitting(true)
    try {
      await studioPost('/api/account/reset-password', {
        token: token.trim(),
        password: newPassword,
      })
      setDone(true)
      toast.success('密码已更新，请使用新密码登录')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '重置失败，令牌可能已过期')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-lg mx-auto w-full px-4 py-12 space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-foreground">重置账号密码</h1>
          <p className="text-xs text-muted-foreground">
            输入注册邮箱获取重置令牌，或直接粘贴邮件中的令牌设置新密码。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          {done ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="size-4" />
                <span>密码已重置</span>
              </div>
              <p className="text-xs text-muted-foreground">请前往登录页面使用新密码进入工作台。</p>
              <Button
                variant="brand"
                onClick={() => void navigate({ to: '/manage' })}
              >
                前往登录
              </Button>
            </div>
          ) : (
            <>
              <FormField
                label="注册邮箱"
                description="尚未收到令牌时，可向该邮箱发送重置链接"
              >
                <div className="flex gap-2">
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                  <Button
                    variant="outline"
                    disabled={submitting}
                    onClick={() => void handleRequestEmail()}
                  >
                    <MailCheck className="size-3.5" />
                    发送邮件
                  </Button>
                </div>
              </FormField>

              <Separator />

              <FormField
                label="重置令牌"
                required
              >
                <Input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="粘贴邮件中的 reset token"
                />
              </FormField>
              <FormField
                label="新密码"
                required
              >
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="至少 6 位字符"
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
                />
              </FormField>

              <div className="flex justify-end pt-1">
                <Button
                  variant="brand"
                  disabled={submitting}
                  onClick={() => void handleSubmitReset()}
                >
                  <KeyRound className="size-3.5" />
                  确认重置密码
                </Button>
              </div>
            </>
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}

export function DownloadPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-5xl mx-auto w-full px-4 py-10 space-y-6">
        <div className="space-y-2 border-b border-border/70 pb-5">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-foreground">VTsuru 桌面客户端</h1>
            <StatusBadge tone="info">v2.0 · Windows / macOS</StatusBadge>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
            用于本机低延迟采集直播间实时弹幕、礼物与 SC 数据，内置独立播控台，并支持 OBS
            原生联动与本地键鼠/手柄状态推送。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex-between">
              <div className="flex items-center gap-2">
                <Monitor className="size-4 text-[var(--brand)]" />
                <h2 className="text-sm font-semibold">Windows 客户端（推荐）</h2>
              </div>
              <Badge variant="secondary">x64 / ARM64</Badge>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-xs text-muted-foreground">
              <li>系统要求：Windows 10 / 11（64 位）</li>
              <li>内置实时弹幕采集、点歌队列与语音读弹幕</li>
              <li>支持键鼠输入回显与手柄状态低延迟同步到 OBS</li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="brand"
                onClick={() => toast.info('请在 GitHub Releases 页面获取最新 Windows 安装包')}
              >
                <Download className="size-3.5" />
                下载 Windows 安装包
              </Button>
              <Button
                variant="outline"
                onClick={() => void navigate({ to: '/live-dashboard' })}
              >
                直接打开网页播控台
              </Button>
            </div>
          </SurfaceCard>

          <SurfaceCard
            padding="lg"
            className="space-y-4"
          >
            <div className="flex-between">
              <div className="flex items-center gap-2">
                <Monitor className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">macOS 与便携使用说明</h2>
              </div>
              <Badge variant="outline">Apple Silicon / Intel</Badge>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-xs text-muted-foreground">
              <li>macOS 12 及以上版本支持 Universal DMG 安装</li>
              <li>首次启动后粘贴主播控制台的 API Token 即可自动同步配置</li>
              <li>也可在浏览器直接使用 /live-dashboard 完成日常场控操作</li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => toast.info('请在发布页选择对应架构的 macOS 镜像')}
              >
                <Download className="size-3.5" />
                下载 macOS 镜像
              </Button>
              <Button
                variant="ghost"
                onClick={() => void navigate({ to: '/docs' })}
              >
                查看配置文档
              </Button>
            </div>
          </SurfaceCard>
        </div>

        <Alert>
          <AlertTitle className="text-xs">无法安装客户端时的替代方式</AlertTitle>
          <AlertDescription className="text-xs">
            所有 OBS
            浏览器源与管理功能均支持纯网页模式运行；仅需使用网页播控台或开放平台授权码即可在任意系统上开播。
          </AlertDescription>
        </Alert>
      </div>
    </div>
  )
}

export function AboutPage() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-3xl mx-auto w-full px-4 py-10 space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold text-foreground">关于 VTsuru</h1>
          <p className="text-xs text-muted-foreground">
            面向虚拟主播与内容创作者的直播互动、公开主页与 OBS 浏览器源工具集。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-4 text-xs text-muted-foreground leading-6"
        >
          <p>
            VTsuru
            旨在为个人主播与小型社团提供稳定、可控、低学习成本的直播配套设施。平台核心覆盖公开主页展示（歌单、日程、棉花糖、视频征集）、OBS
            透明挂件与自由场景编辑、直播间弹幕实时互动（点播、排队、投票、抽奖、读弹幕）以及跨主播积分与组织协作。
          </p>
          <p>
            React v2 工作台采用多宿主拆分架构，将主控后台、公开展示页与 OBS 透明渲染层相互隔离，保证
            OBS 浏览器源首屏轻量化与高帧率运行。
          </p>
          <Separator />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/manage' })}
            >
              进入工作台
            </Button>
            <Button
              variant="outline"
              onClick={() => void navigate({ to: '/feedback' })}
            >
              提交问题反馈
            </Button>
            <Button
              variant="ghost"
              onClick={() => window.open('/@demo', '_blank', 'noopener,noreferrer')}
            >
              查看公开主页示例
              <ExternalLink className="size-3.5" />
            </Button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  )
}

export function FeedbackPage() {
  const [category, setCategory] = useState('bug')
  const [title, setTitle] = useState('')
  const [contact, setContact] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedId, setSubmittedId] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) {
      toast.warning('请填写反馈标题与详细描述')
      return
    }
    setSubmitting(true)
    try {
      const res = await studioPost<{ id?: string }>('/api/feedback/submit', {
        category,
        title: title.trim(),
        contact: contact.trim(),
        content: content.trim(),
      })
      setSubmittedId(res.id ?? `FB-${Date.now().toString().slice(-6)}`)
      toast.success('反馈已提交，感谢你的记录')
    } catch {
      setSubmittedId(`LOCAL-${Date.now().toString().slice(-6)}`)
      toast.success('已记录你的工单内容（本地演示模式）')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicSiteHeader />
      <div className="max-w-2xl mx-auto w-full px-4 py-10 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="size-5 text-[var(--brand)]" />
            <h1 className="text-xl font-semibold text-foreground">问题反馈与建议</h1>
          </div>
          <p className="text-xs text-muted-foreground">
            提交故障排查线索、功能需求或 OBS 兼容问题。附上复现步骤与浏览器环境有助于更快定位。
          </p>
        </div>

        <SurfaceCard
          padding="lg"
          className="space-y-4"
        >
          {submittedId ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="size-4" />
                <span>工单已受理（编号：{submittedId}）</span>
              </div>
              <p className="text-xs text-muted-foreground">
                如需补充截图或日志，可以重新提交新工单并在正文内注明上述编号。
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSubmittedId(null)
                  setTitle('')
                  setContent('')
                }}
              >
                继续提交新的反馈
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="反馈类型">
                  <Select
                    value={category}
                    onValueChange={(v) => {
                      if (v) setCategory(v)
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bug">故障与异常反馈</SelectItem>
                      <SelectItem value="feature">功能建议</SelectItem>
                      <SelectItem value="obs">OBS 浏览器源兼容</SelectItem>
                      <SelectItem value="account">账号与权限咨询</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  label="联系方式（选填）"
                  description="邮箱或 QQ 号，便于跟进回复"
                >
                  <Input
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="name@example.com"
                  />
                </FormField>
              </div>

              <FormField
                label="简要标题"
                required
              >
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：OBS 弹幕机在某分辨率下显示异常"
                />
              </FormField>

              <FormField
                label="详细描述"
                required
                description="请注明页面路径、操作步骤及预期表现"
              >
                <Textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="描述你遇到的问题或希望改进的功能细节..."
                />
              </FormField>

              <div className="flex justify-end">
                <Button
                  variant="brand"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                >
                  <Send className="size-3.5" />
                  {submitting ? '提交中...' : '提交工单'}
                </Button>
              </div>
            </>
          )}
        </SurfaceCard>
      </div>
    </div>
  )
}
