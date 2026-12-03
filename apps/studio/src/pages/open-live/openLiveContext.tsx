import { useNavigate, useRouter } from '@tanstack/react-router'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  SimpleTooltip,
  StatusBadge,
  SurfaceCard,
  toast,
  VtsuruLogo,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Gift,
  Home,
  KeyRound,
  LayoutGrid,
  ListOrdered,
  MessageSquareMore,
  Moon,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Sun,
  SunMoon,
  Volume2,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { useStudioTheme } from '../../auth/theme'
import type { OpenLiveControllerState } from './openLiveSession'

interface OpenLiveModuleMeta {
  id: 'lottery' | 'live-request' | 'queue' | 'danmuji' | 'speech' | 'tools'
  title: string
  shortTitle: string
  desc: string
  icon: LucideIcon
  exemptCode?: boolean
}

export const OPEN_LIVE_MODULES: OpenLiveModuleMeta[] = [
  {
    id: 'lottery',
    title: '弹幕抽奖',
    shortTitle: '抽奖',
    desc: '通过实时弹幕或礼物收集参与观众并执行多种模式抽奖，支持 OBS 同步展示。',
    icon: Gift,
  },
  {
    id: 'live-request',
    title: '弹幕点播',
    shortTitle: '点播',
    desc: '接收直播间弹幕或 SC 点歌指令，管理待播队列、切歌与 OBS 歌单组件。',
    icon: PlayCircle,
  },
  {
    id: 'queue',
    title: '弹幕排队',
    shortTitle: '排队',
    desc: '管理水友赛与连麦车队（支持 1~5 人编队），自动监听弹幕入队/退队与过滤。',
    icon: ListOrdered,
  },
  {
    id: 'speech',
    title: '语音读弹幕',
    shortTitle: '读弹幕',
    desc: '使用浏览器 Web Speech 或自定义 TTS 朗读直播间弹幕、礼物与醒目留言。',
    icon: Volume2,
  },
  {
    id: 'danmuji',
    title: '弹幕机',
    shortTitle: '弹幕机',
    desc: '实时渲染弹幕、礼物、舰长与 SC 消息流，自定义外观配色并生成 OBS 链接。',
    icon: MessageSquareMore,
  },
  {
    id: 'tools',
    title: '实用工具箱',
    shortTitle: '工具箱',
    desc: 'OBS 地址构建、对比度检测、二维码、码率估算等 11 项工具，免身份码可用。',
    icon: Wrench,
    exemptCode: true,
  },
]

interface OpenLiveShellProps {
  controller: OpenLiveControllerState
  activeKey: string
  pageTitle: string
  requireCode?: boolean
  children: ReactNode
}

export function OpenLiveShell({
  controller,
  activeKey,
  pageTitle,
  requireCode = false,
  children,
}: OpenLiveShellProps) {
  const navigate = useNavigate()
  const { history } = useRouter()
  const mode = useStudioTheme((state) => state.mode)
  const cycleTheme = useStudioTheme((state) => state.cycleTheme)
  const [siderCollapsed, setSiderCollapsed] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [codeDialogOpen, setCodeDialogOpen] = useState(false)
  const [codeInput, setCodeInput] = useState(controller.code)

  const { bridge, hasCode, isDemoPreview, code, searchSuffix } = controller
  const anchorInfo = bridge.sessionInfo?.anchor_info
  const anchorName = anchorInfo?.uname || bridge.anchorName || (hasCode ? '未命名主播' : '未连接')
  const anchorAvatar = anchorInfo?.uface || bridge.anchorAvatar || ''
  const roomId = anchorInfo?.room_id || bridge.roomId

  const statusTone =
    bridge.status === 'connected'
      ? 'success'
      : bridge.status === 'connecting' || bridge.status === 'reconnecting'
        ? 'warning'
        : bridge.status === 'error'
          ? 'danger'
          : 'neutral'

  const statusLabel = isDemoPreview
    ? '演示连接中'
    : bridge.status === 'connected'
      ? `已连接${roomId ? ` · ${roomId}` : ''}`
      : bridge.status === 'connecting'
        ? '连接中...'
        : bridge.status === 'reconnecting'
          ? '重连中...'
          : bridge.status === 'error'
            ? '连接异常'
            : hasCode
              ? '未连接'
              : '等待身份码'

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : SunMoon

  const navigateWithQuery = (to: string) => {
    history.push(`${to}${searchSuffix}`)
  }

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background text-foreground">
      {/* Top Bar */}
      <header className="h-12 border-b border-border flex-between px-4 shrink-0 bg-card gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button
            variant="ghost"
            className="px-1.5 gap-2"
            onClick={() => navigateWithQuery('/open-live')}
          >
            <VtsuruLogo className="size-5 shrink-0" />
            <span className="font-semibold text-sm text-foreground truncate">VTsuru 开放平台</span>
          </Button>
          <span className="hidden sm:inline text-muted-foreground text-xs border-l border-border pl-2.5 truncate">
            {pageTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <StatusBadge tone={statusTone}>
            {bridge.status === 'connected' ? (
              <Wifi className="size-3" />
            ) : (
              <WifiOff className="size-3" />
            )}
            <span>{statusLabel}</span>
          </StatusBadge>

          {hasCode && !isDemoPreview ? (
            <SimpleTooltip content="重新连接开放平台弹幕服务">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="重新连接"
                disabled={bridge.status === 'connecting'}
                onClick={() => void bridge.connect()}
              >
                <RefreshCw
                  className={bridge.status === 'connecting' ? 'size-3.5 animate-spin' : 'size-3.5'}
                />
              </Button>
            </SimpleTooltip>
          ) : null}

          <SimpleTooltip content="配置 / 调试身份码 (Code)">
            <Button
              variant="outline"
              aria-label={hasCode ? '切换 Code' : '输入 Code'}
              onClick={() => {
                setCodeInput(code)
                setCodeDialogOpen(true)
              }}
            >
              <KeyRound className="size-3.5" />
              <span className="hidden md:inline">{hasCode ? '切换 Code' : '输入 Code'}</span>
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content={`主题：${mode}`}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="切换主题"
              onClick={cycleTheme}
            >
              <ThemeIcon className="size-3.5" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content="返回主站首页">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="返回主站首页"
              onClick={() => void navigate({ to: '/' })}
            >
              <Home className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Collapsible Sidebar */}
        <aside
          className={`border-r border-border bg-card flex flex-col shrink-0 transition-[width] duration-150 select-none overflow-hidden ${
            siderCollapsed ? 'w-14' : 'w-48'
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1.5 border-b border-border/70">
            {!siderCollapsed ? (
              <span className="text-[11px] font-medium text-muted-foreground px-1">模块导航</span>
            ) : null}
            <SimpleTooltip content={siderCollapsed ? '展开侧边栏' : '收起侧边栏'}>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={siderCollapsed ? '展开侧边栏' : '收起侧边栏'}
                className="text-muted-foreground ml-auto"
                onClick={() => setSiderCollapsed((v) => !v)}
              >
                {siderCollapsed ? (
                  <ChevronRight className="size-3.5" />
                ) : (
                  <ChevronLeft className="size-3.5" />
                )}
              </Button>
            </SimpleTooltip>
          </div>

          {hasCode || bridge.sessionInfo ? (
            <div className="p-3 flex flex-col items-center gap-1.5 border-b border-border/70">
              <Avatar className="size-9 border border-border">
                <AvatarImage src={anchorAvatar} />
                <AvatarFallback className="text-xs">{anchorName.slice(0, 1)}</AvatarFallback>
              </Avatar>
              {!siderCollapsed ? (
                <div className="w-full text-center space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-foreground truncate">{anchorName}</div>
                  {roomId ? (
                    <div className="text-[11px] text-muted-foreground font-mono">房间 {roomId}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <nav className="flex-1 overflow-y-auto p-2 space-y-1">
            <Button
              variant={activeKey === 'index' ? 'secondary' : 'ghost'}
              className={`w-full ${siderCollapsed ? 'justify-center px-0' : 'justify-start gap-2'}`}
              onClick={() => navigateWithQuery('/open-live')}
            >
              <LayoutGrid className="size-3.5 shrink-0" />
              {!siderCollapsed ? <span>平台概览</span> : null}
            </Button>

            {OPEN_LIVE_MODULES.map((mod) => {
              const Icon = mod.icon
              const isActive = activeKey === mod.id
              const targetPath = mod.id === 'tools' ? '/open-live/tools' : `/open-live/${mod.id}`
              return (
                <Button
                  key={mod.id}
                  variant={isActive ? 'secondary' : 'ghost'}
                  className={`w-full ${siderCollapsed ? 'justify-center px-0' : 'justify-start gap-2'}`}
                  onClick={() => navigateWithQuery(targetPath)}
                >
                  <Icon className={`size-3.5 shrink-0 ${isActive ? 'text-[var(--brand)]' : ''}`} />
                  {!siderCollapsed ? (
                    <span className="truncate flex-1 text-left">{mod.title}</span>
                  ) : null}
                  {!siderCollapsed && mod.exemptCode ? (
                    <Badge
                      variant="outline"
                      size="xs"
                    >
                      免码
                    </Badge>
                  ) : null}
                </Button>
              )
            })}
          </nav>

          {!siderCollapsed ? (
            <div className="p-2.5 border-t border-border/70 text-[11px] text-muted-foreground flex-between gap-1">
              <span>幻星 H5 独立工作台</span>
              <Button
                variant="link"
                size="xs"
                onClick={() => void navigate({ to: '/about' })}
              >
                关于
              </Button>
            </div>
          ) : null}
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-background p-4 sm:p-5 space-y-4">
          {!bannerDismissed && !bridge.isServerFetcherOnline ? (
            <Alert className="bg-amber-500/5 border-amber-500/30">
              <AlertTriangle className="size-4 text-amber-500" />
              <AlertTitle className="text-xs font-semibold flex-between gap-2">
                <span>后台标签页保活提醒</span>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="关闭提醒"
                  onClick={() => setBannerDismissed(true)}
                >
                  <X className="size-3.5" />
                </Button>
              </AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                当浏览器处于后台时，计时器与 WebSocket 连接会受到节流限制，建议保持此页面可见或安装{' '}
                <Button
                  variant="link"
                  size="xs"
                  className="px-0.5 h-auto"
                  onClick={() => void navigate({ to: '/download' })}
                >
                  VTsuru 桌面客户端 / EventFetcher
                </Button>
                以获得稳定长连接。
              </AlertDescription>
            </Alert>
          ) : null}

          {bridge.error && !isDemoPreview ? (
            <Alert variant="destructive">
              <AlertDescription className="flex-between gap-2 flex-wrap">
                <span>弹幕客户端连接异常：{bridge.error}</span>
                <Button
                  variant="outline"
                  onClick={() => void bridge.connect()}
                >
                  重试连接
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          {requireCode && !hasCode ? (
            <SurfaceCard
              padding="lg"
              className="max-w-xl mx-auto space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <KeyRound className="size-4 text-amber-500" />
                <span>需要幻星开放平台身份码 (?Code=)</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                当前模块需要幻星开放平台注入的 <code className="font-mono">?Code=</code>{' '}
                参数以建立直播间弹幕连接。你可以粘贴身份码连接真实直播间，或开启本地演示模式直接体验全部交互。
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="brand"
                  onClick={() => {
                    setCodeInput('')
                    setCodeDialogOpen(true)
                  }}
                >
                  <KeyRound className="size-3.5" />
                  输入身份码连接
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    controller.enterDemoPreview()
                    toast.success('已开启开放平台本地演示模式')
                  }}
                >
                  <Sparkles className="size-3.5 text-brand" />
                  本地演示模拟
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigateWithQuery('/open-live/tools')}
                >
                  <Wrench className="size-3.5" />
                  使用免码工具箱
                </Button>
              </div>
            </SurfaceCard>
          ) : (
            children
          )}
        </main>
      </div>

      <Dialog
        open={codeDialogOpen}
        onOpenChange={setCodeDialogOpen}
      >
        <DialogContent className="sm:max-w-md p-4 space-y-3">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm font-semibold">开放平台身份码 (Code)</DialogTitle>
            <DialogDescription className="text-xs">
              通常由 B 站幻星 H5 插件启动参数自动传入；也可在此手动填写测试或切换为本地演示模式。
            </DialogDescription>
          </DialogHeader>
          <FormField label="身份码 Code">
            <Input
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="粘贴幻星身份码..."
              className="font-mono"
            />
          </FormField>
          <DialogFooter className="pt-2 border-t border-border/60 gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                controller.enterDemoPreview()
                setCodeDialogOpen(false)
                toast.success('已切换到本地演示模式')
              }}
            >
              <Sparkles className="size-3.5 text-brand" />
              使用演示模式
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCodeDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="brand"
              onClick={() => {
                controller.applyManualAuth(codeInput)
                setCodeDialogOpen(false)
                if (codeInput.trim()) toast.success('已更新身份码并尝试连接')
              }}
            >
              应用连接
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
