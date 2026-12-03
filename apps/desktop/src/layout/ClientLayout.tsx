import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  SimpleTooltip,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Toaster,
  VtsuruLogo,
  toast,
} from '@vtsuru/ui'
import { FlaskConical } from 'lucide-react'
import {
  Activity,
  Bot,
  Captions,
  ChevronLeft,
  ChevronRight,
  Coins,
  Home,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Music2,
  PanelLeftClose,
  Pause,
  Play,
  Radio,
  Settings,
  SkipForward,
  Sparkles,
  Square,
  UserCheck,
  Users,
  Volume2,
  Wrench,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'

import { GiftOverlayRankingBridge } from '../components/GiftOverlayRankingBridge'
import { useBiliAccountStore } from '../stores/biliAccountStore'
import { useDesktopAuth } from '../stores/desktopAuthStore'
import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { useSpeechStore } from '../stores/speechStore'
import { useWebFetcherStore } from '../stores/webFetcherStore'
import { initDesktopEcosystem } from '../tauri/lifecycle'
import { useClientRuntime } from '../tauri/runtime'
import { ClientStatusBar } from './ClientStatusBar'
import { WindowBar } from './WindowBar'

interface DesktopNavItem {
  path: string
  label: string
  group: '总览' | '直播与互动' | '形象与语音' | '连接与系统'
  icon: React.ComponentType<{ className?: string }>
}

const DESKTOP_NAV_ITEMS: readonly DesktopNavItem[] = [
  { path: '/', label: '桌面主页', group: '总览', icon: Home },
  { path: '/tools', label: '工具与启动台', group: '总览', icon: Wrench },
  { path: '/dashboard', label: '实时播控台', group: '直播与互动', icon: LayoutDashboard },
  { path: '/live-manage', label: '直播间管理', group: '直播与互动', icon: Radio },
  { path: '/music-request', label: '点歌控制台', group: '直播与互动', icon: Music2 },
  {
    path: '/danmaku-window-manage',
    label: '弹幕浮窗设置',
    group: '直播与互动',
    icon: MessageSquare,
  },
  { path: '/gift-window-manage', label: '礼物感谢榜', group: '直播与互动', icon: Coins },
  { path: '/auto-action', label: '自动化流程', group: '直播与互动', icon: Bot },
  { path: '/fans-viewer', label: '粉丝与大航海', group: '直播与互动', icon: Users },
  { path: '/vts', label: 'VTS 控制台', group: '形象与语音', icon: Sparkles },
  { path: '/pngtuber', label: 'PNGtuber 驱动', group: '形象与语音', icon: Mic },
  { path: '/read-danmaku', label: 'TTS 读弹幕', group: '形象与语音', icon: Volume2 },
  { path: '/transcription', label: 'AI 语音转写', group: '形象与语音', icon: Captions },
  { path: '/fetcher', label: 'EventFetcher', group: '连接与系统', icon: Activity },
  { path: '/accounts', label: '账号与凭据池', group: '连接与系统', icon: UserCheck },
  { path: '/settings', label: '客户端设置', group: '连接与系统', icon: Settings },
  { path: '/test', label: '开发与测试工具', group: '连接与系统', icon: FlaskConical },
]

function SpeechMiniController({
  currentPath,
  onNavigate,
}: {
  currentPath: string
  onNavigate: (to: string) => void
}) {
  const isSpeaking = useSpeechStore((s) => s.isSpeaking)
  const isPaused = useSpeechStore((s) => s.isPaused)
  const queueLen = useSpeechStore((s) => s.queue.length)
  const speakingText = useSpeechStore((s) => s.speakingText)
  const enabled = useSpeechStore((s) => s.settings.enabled)
  const togglePause = useSpeechStore((s) => s.togglePause)
  const skipCurrent = useSpeechStore((s) => s.skipCurrent)
  const stopAndClear = useSpeechStore((s) => s.stopAndClear)

  if (!enabled || currentPath === '/read-danmaku' || currentPath === '/dashboard') return null
  if (!isSpeaking && queueLen === 0) return null

  return (
    <div className="fixed right-4 bottom-10 z-40 w-72 rounded-[var(--radius)] border border-border bg-card/95 backdrop-blur p-2.5 shadow-lg">
      <div className="flex-between gap-2 mb-1.5">
        <Button
          size="xs"
          variant="ghost"
          onClick={() => onNavigate('/read-danmaku')}
          className="px-1 font-medium"
        >
          <Volume2 className="size-3.5 text-brand mr-1" />
          TTS 播报 ({queueLen} 排队)
        </Button>
        <div className="flex items-center gap-0.5">
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={togglePause}
            aria-label="暂停或继续朗读"
          >
            {isPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={skipCurrent}
            aria-label="跳过当前朗读"
          >
            <SkipForward className="size-3" />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            onClick={stopAndClear}
            aria-label="停止并清空"
          >
            <Square className="size-3" />
          </Button>
        </div>
      </div>
      <p className="truncate text-xs text-muted-foreground">{speakingText || '等待播报队列...'}</p>
    </div>
  )
}

function DesktopAuthGate() {
  const loginWithToken = useDesktopAuth((s) => s.loginWithToken)
  const loginWithPassword = useDesktopAuth((s) => s.loginWithPassword)
  const enterDemoMode = useDesktopAuth((s) => s.enterDemoMode)
  const loading = useDesktopAuth((s) => s.loading)
  const [token, setToken] = useState('')
  const [accountName, setAccountName] = useState('')
  const [password, setPassword] = useState('')

  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await loginWithToken(token)
      toast.success('桌面端登录成功')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Token 登录失败')
    }
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await loginWithPassword(accountName, password)
      toast.success('登录成功')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '账号登录失败')
    }
  }

  return (
    <div className="flex-1 flex-center bg-muted/30 p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1.5">
          <div className="flex items-center gap-2">
            <VtsuruLogo className="size-5 text-brand" />
            <CardTitle className="text-base">VTsuru 桌面客户端</CardTitle>
          </div>
          <CardDescription>
            连接 B 站直播弹幕采集、OBS 场景滤镜协同、VTube Studio 与桌面自动化工作流。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs defaultValue="token">
            <TabsList className="w-full">
              <TabsTrigger
                value="token"
                className="flex-1"
              >
                VTsuru Token
              </TabsTrigger>
              <TabsTrigger
                value="password"
                className="flex-1"
              >
                账号密码
              </TabsTrigger>
            </TabsList>
            <TabsContent
              value="token"
              className="pt-3"
            >
              <form
                onSubmit={(e) => void handleTokenSubmit(e)}
                className="space-y-3"
              >
                <FormField label="网页控制台复制的登录 Token">
                  <Input
                    type="password"
                    placeholder="粘贴你的 VTsuru Token"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </FormField>
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={loading}
                >
                  {loading ? '正在校验...' : '使用 Token 登录'}
                </Button>
              </form>
            </TabsContent>
            <TabsContent
              value="password"
              className="pt-3"
            >
              <form
                onSubmit={(e) => void handlePasswordSubmit(e)}
                className="space-y-3"
              >
                <FormField label="用户名 / 绑定邮箱">
                  <Input
                    placeholder="name@example.com"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                  />
                </FormField>
                <FormField label="密码">
                  <Input
                    type="password"
                    placeholder="输入登录密码"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </FormField>
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={loading}
                >
                  {loading ? '登录中...' : '登录'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>

          <div className="border-t border-border pt-3 flex-between gap-2">
            <span className="text-xs text-muted-foreground">无需账号即可体验完整桌面端能力</span>
            <Button
              variant="outline"
              onClick={enterDemoMode}
            >
              体验演示客户端
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function ClientLayout({
  currentPath,
  onNavigate,
  children,
}: {
  currentPath: string
  onNavigate: (to: string) => void
  children: ReactNode
}) {
  const initAuth = useDesktopAuth((s) => s.init)
  const initialized = useDesktopAuth((s) => s.initialized)
  const account = useDesktopAuth((s) => s.account)
  const isDemoMode = useDesktopAuth((s) => s.isDemoMode)
  const collapsed = useDesktopSettings((s) => s.settings.sidebarCollapsed)
  const updateSettings = useDesktopSettings((s) => s.updateSettings)
  const needsUpgrade = useClientRuntime((s) => s.needsUpgradeBanner)
  const mainBili = useBiliAccountStore(
    (s) => s.accounts.find((a) => a.id === s.routing.mainAccountId) ?? s.accounts[0],
  )
  const fetcherState = useWebFetcherStore((s) => s.state)
  const danmakuOpen = useOverlayWindowStore((s) => s.danmakuOpen)
  const giftOpen = useOverlayWindowStore((s) => s.giftOpen)
  const giftShowRanking = useOverlayWindowStore((s) => s.giftSettings.showRanking)

  useEffect(() => {
    void initAuth()
  }, [initAuth])

  useEffect(() => {
    if (!account) return
    let dispose: (() => void) | undefined
    let cancelled = false
    void initDesktopEcosystem().then((fn) => {
      if (cancelled) fn()
      else dispose = fn
    })
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [account])

  const groups: Array<DesktopNavItem['group']> = ['总览', '直播与互动', '形象与语音', '连接与系统']

  return (
    <main
      data-host="desktop"
      className="h-screen w-screen overflow-hidden flex flex-col bg-background text-foreground"
    >
      <WindowBar onGoLiveManage={() => onNavigate('/live-manage')} />

      {!initialized ? (
        <div className="flex-1 flex-center text-xs text-muted-foreground">
          正在初始化桌面环境...
        </div>
      ) : !account ? (
        <DesktopAuthGate />
      ) : (
        <>
          {needsUpgrade && (
            <Alert className="rounded-none border-x-0 border-t-0 py-1.5 px-4 bg-amber-500/10 border-amber-500/30">
              <AlertTitle className="text-xs font-semibold">桌面外壳版本偏低</AlertTitle>
              <AlertDescription className="text-xs">
                部分原生能力需要 v0.1.14 以上桌面安装包，请前往设置页检查更新。
              </AlertDescription>
            </Alert>
          )}

          <div className="flex-1 min-h-0 flex">
            <aside
              className={`${
                collapsed ? 'w-14' : 'w-52'
              } shrink-0 border-r border-border bg-card flex flex-col transition-all duration-150`}
            >
              <div className="p-2 border-b border-border flex items-center justify-between gap-1">
                {!collapsed && (
                  <div className="flex items-center gap-1.5 min-w-0 px-1">
                    <StatusBadge tone={fetcherState === 'connected' ? 'success' : 'neutral'}>
                      {fetcherState === 'connected' ? '采集中' : '待机'}
                    </StatusBadge>
                    {isDemoMode && <Badge variant="secondary">演示</Badge>}
                  </div>
                )}
                <SimpleTooltip content={collapsed ? '展开侧栏' : '收起侧栏'}>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => void updateSettings({ sidebarCollapsed: !collapsed })}
                    aria-label="切换侧栏"
                  >
                    {collapsed ? (
                      <ChevronRight className="size-3.5" />
                    ) : (
                      <PanelLeftClose className="size-3.5" />
                    )}
                  </Button>
                </SimpleTooltip>
              </div>

              <nav className="flex-1 overflow-y-auto scrollbar-thin p-2 space-y-3">
                {groups.map((grp) => (
                  <div
                    key={grp}
                    className="space-y-0.5"
                  >
                    {!collapsed && (
                      <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                        {grp}
                      </div>
                    )}
                    {DESKTOP_NAV_ITEMS.filter((i) => i.group === grp).map((item) => {
                      const Icon = item.icon
                      const active = currentPath === item.path
                      const showDot =
                        (item.path === '/danmaku-window-manage' && danmakuOpen) ||
                        (item.path === '/gift-window-manage' && giftOpen)
                      const btn = (
                        <Button
                          key={item.path}
                          variant={active ? 'secondary' : 'ghost'}
                          className={`w-full ${
                            collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                          }`}
                          onClick={() => onNavigate(item.path)}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className={`size-3.5 shrink-0 ${active ? 'text-brand' : ''}`} />
                            {!collapsed && <span className="truncate">{item.label}</span>}
                          </span>
                          {!collapsed && showDot && (
                            <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                          )}
                        </Button>
                      )
                      return collapsed ? (
                        <SimpleTooltip
                          key={item.path}
                          content={item.label}
                          side="right"
                        >
                          {btn}
                        </SimpleTooltip>
                      ) : (
                        btn
                      )
                    })}
                  </div>
                ))}
              </nav>

              {!collapsed && (
                <div className="p-2.5 border-t border-border space-y-1.5 bg-muted/20">
                  <div className="flex-between text-xs">
                    <span className="truncate font-medium">{account.biliUname}</span>
                    <ChevronLeft className="size-3 text-muted-foreground rotate-180" />
                  </div>
                  <div className="flex-between text-[11px] text-muted-foreground">
                    <span>主号 Cookie</span>
                    <StatusBadge tone={mainBili?.isValid ? 'success' : 'warning'}>
                      {mainBili?.isValid ? '有效' : '未配置'}
                    </StatusBadge>
                  </div>
                </div>
              )}
            </aside>

            <div className="flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-thin bg-muted/20 p-4">
              {children}
            </div>
          </div>

          {giftOpen && giftShowRanking && <GiftOverlayRankingBridge />}
          <SpeechMiniController
            currentPath={currentPath}
            onNavigate={onNavigate}
          />
          <ClientStatusBar onNavigate={onNavigate} />
        </>
      )}

      <Toaster richColors />
    </main>
  )
}
