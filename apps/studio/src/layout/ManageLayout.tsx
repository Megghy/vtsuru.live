import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { unwrapOk, useAuthCredentialRevision } from '@vtsuru/api'
import { postApiAccountSendVerifyEmail } from '@vtsuru/api/generated/account'
import { readLocalPref, writeLocalPref } from '@vtsuru/platform'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Spin,
  SurfaceCard,
  Tabs,
  TabsList,
  TabsTrigger,
  toast,
  VtsuruLogo,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronRight,
  Clapperboard,
  Download,
  ExternalLink,
  Info,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Star,
  Sun,
  User,
  UserCheck,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { AssistantHost, AssistantTrigger } from '../assistant/AssistantHost'
import { withAsParam } from '../auth/account'
import { useStudioTheme } from '../auth/theme'
import { useAccount } from '../auth/useAccount'
import { CommandPalette } from './CommandPalette'
import { ManageAuthGate } from './ManageAuthGate'
import {
  findNavTitleByPath,
  STREAMER_NAV_GROUPS,
  USER_NAV_GROUPS,
  type ManageNavGroup,
  type ManageNavItem,
  type ManageWorkspaceKind,
} from './navigation'

const KEY_FAVORITES = 'vtsuru:studio:favorite-nav'
const KEY_COLLAPSED = 'vtsuru:studio:sider-collapsed'
const KEY_EXPANDED_GROUPS = 'vtsuru:studio:expanded-groups'

const DEFAULT_EXPANDED_GROUPS = ['favorites', 'common', 'data', 'tools', 'danmaku']
const FULLBLEED_PATHS = new Set(['/manage/obs-scene-editor', '/manage/user-page-builder'])

interface ShellNotificationItem {
  id: string
  title: string
  detail: string
  time: string
  read: boolean
  to?: string
}

const INITIAL_NOTIFICATIONS: readonly ShellNotificationItem[] = [
  {
    id: 'n-obs-scene',
    title: 'OBS 场景编辑器与挂件库已就绪',
    detail: '支持多场景画布编排与单浏览器源输出，可在左侧快捷栏直接打开。',
    time: '系统提示',
    read: false,
    to: '/manage/obs-scene-editor',
  },
  {
    id: 'n-page-theme',
    title: '个人主页支持 7 套整站主题',
    detail: '可在主页装修中切换主题模板并实时预览公开页展示效果。',
    time: '更新动态',
    read: false,
    to: '/manage/user-page-builder',
  },
  {
    id: 'n-shortcut',
    title: '快捷命令面板已启用',
    detail: '按 Ctrl+K 或 Cmd+K 可随时检索并跳转至任意工作台页面。',
    time: '使用技巧',
    read: true,
  },
]

export interface ManageLayoutProps {
  children: ReactNode
}

export function ManageLayout({ children }: ManageLayoutProps) {
  const location = useLocation()
  const authRevision = useAuthCredentialRevision()
  const navigate = useNavigate()
  const {
    account,
    biliAuth,
    userUnclaimedGrantCount,
    isLoading,
    isDemoMode,
    impersonatingAs,
    logout,
    exitDemoMode,
  } = useAccount()
  const mode = useStudioTheme((state) => state.mode)
  const cycleTheme = useStudioTheme((state) => state.cycleTheme)

  const [collapsed, setCollapsed] = useState<boolean>(() => readLocalPref(KEY_COLLAPSED, false))
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [favorites, setFavorites] = useState<string[]>(() =>
    readLocalPref<string[]>(KEY_FAVORITES, ['manage-song-list', 'manage-question-box']),
  )
  const [expandedGroups, setExpandedGroups] = useState<string[]>(() =>
    readLocalPref<string[]>(KEY_EXPANDED_GROUPS, DEFAULT_EXPANDED_GROUPS),
  )
  const [notifications, setNotifications] = useState<ShellNotificationItem[]>(() => [
    ...INITIAL_NOTIFICATIONS,
  ])
  const [resendingEmail, setResendingEmail] = useState(false)

  const pathname = location.pathname
  const workspace: ManageWorkspaceKind = pathname.startsWith('/manage/user') ? 'user' : 'streamer'
  const isFullbleed = FULLBLEED_PATHS.has(pathname)

  if (isLoading) {
    return (
      <div
        data-scope="manage"
        className="min-h-screen flex-center bg-background"
      >
        <Spin label="正在加载账号信息..." />
      </div>
    )
  }

  const hasAccess =
    workspace === 'user'
      ? Boolean(account || biliAuth?.isAuthed)
      : Boolean(account && account.id > 0)

  if (!hasAccess) {
    return <ManageAuthGate />
  }

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      writeLocalPref(KEY_COLLAPSED, next)
      return next
    })
  }

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      writeLocalPref(KEY_FAVORITES, next)
      return next
    })
  }

  const toggleGroupExpanded = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
      writeLocalPref(KEY_EXPANDED_GROUPS, next)
      return next
    })
  }

  const switchWorkspace = (next: ManageWorkspaceKind) => {
    if (next === workspace) return
    void navigate({ to: next === 'user' ? '/manage/user/points' : '/manage' })
    setMobileOpen(false)
  }

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })))
  }

  const unreadCount = notifications.filter((item) => !item.read).length

  const allStreamerItems = STREAMER_NAV_GROUPS.flatMap((g) => g.items)
  const favoriteItems = favorites
    .map((id) => allStreamerItems.find((item) => item.id === id))
    .filter((item): item is ManageNavItem => Boolean(item))

  const groups: ManageNavGroup[] =
    workspace === 'user'
      ? USER_NAV_GROUPS
      : favoriteItems.length > 0
        ? [{ id: 'favorites', label: '我的收藏', items: favoriteItems }, ...STREAMER_NAV_GROUPS]
        : STREAMER_NAV_GROUPS

  const isEmailVerified = account?.isEmailVerified ?? true
  const isBiliVerified = account?.isBiliVerified ?? false

  const handleNavClick = (item: ManageNavItem) => {
    if (item.requiresBiliVerified && !isBiliVerified) {
      toast.warning('请先在控制台总览绑定 B 站主播身份码')
      void navigate({ to: '/manage' })
      setMobileOpen(false)
      return
    }
    void navigate({ to: item.to })
    setMobileOpen(false)
  }

  const handleQuickGo = (to: string) => {
    void navigate({ to })
    setMobileOpen(false)
  }

  const handleResendEmail = async () => {
    setResendingEmail(true)
    try {
      unwrapOk(await postApiAccountSendVerifyEmail(withAsParam()))
      toast.success('验证邮件已发送，请查收邮箱')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发送失败，请稍后重试')
    } finally {
      setResendingEmail(false)
    }
  }

  const pageTitle = findNavTitleByPath(pathname)
  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor
  const themeLabel = mode === 'dark' ? '深色模式' : mode === 'light' ? '浅色模式' : '跟随系统'
  const accountDisplayName = account?.name || biliAuth?.name || ''
  const publicPageHref = account?.name ? `/@${encodeURIComponent(account.name)}` : '/@demo'

  const isNavItemActive = (to: string) =>
    pathname === to || (to !== '/manage' && pathname.startsWith(`${to}/`))

  const renderSidebarContent = (isCompact: boolean, isMobileSheet = false) => (
    <div className="flex flex-col h-full bg-card">
      {isMobileSheet ? (
        <div className="h-[var(--vtsuru-header-height)] px-3 border-b border-border flex items-center gap-2 shrink-0">
          <VtsuruLogo className="size-[22px]" />
          <span className="text-sm font-bold tracking-tight text-foreground">VTSURU CENTER</span>
          <Badge
            variant="brand"
            size="xs"
            className="ml-auto"
          >
            {workspace === 'streamer' ? '主播后台' : '观众中心'}
          </Badge>
        </div>
      ) : null}

      {/* 顶部工作区切换 + 主播双列快捷组 */}
      <div
        className={`border-b border-border/70 flex flex-col gap-1.5 shrink-0 ${
          isCompact ? 'p-1.5 items-center' : 'p-2.5'
        }`}
      >
        {isCompact ? (
          <SimpleTooltip
            content={
              workspace === 'streamer'
                ? '当前：主播后台（点击切换观众中心）'
                : '当前：观众中心（点击切换主播后台）'
            }
            side="right"
          >
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="切换工作区"
              onClick={() => switchWorkspace(workspace === 'streamer' ? 'user' : 'streamer')}
            >
              {workspace === 'streamer' ? (
                <Radio className="size-4 text-brand" />
              ) : (
                <User className="size-4 text-brand" />
              )}
            </Button>
          </SimpleTooltip>
        ) : (
          <Tabs
            value={workspace}
            onValueChange={(val) => {
              if (val === 'streamer' || val === 'user') switchWorkspace(val)
            }}
          >
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="streamer">
                <Radio className="size-3.5" />
                主播
              </TabsTrigger>
              <TabsTrigger value="user">
                <User className="size-3.5" />
                观众
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {workspace === 'streamer' ? (
          isCompact ? (
            <div className="flex flex-col items-center gap-1 pt-0.5">
              <SimpleTooltip
                content="面板总览"
                side="right"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={
                    pathname === '/manage'
                      ? 'bg-brand-soft text-brand border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                      : ''
                  }
                  aria-label="面板总览"
                  onClick={() => handleQuickGo('/manage')}
                >
                  <LayoutDashboard className="size-4" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip
                content="主页装修"
                side="right"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="bg-brand-soft text-brand border-brand/25 hover:bg-brand-tint hover:text-brand"
                  aria-label="主页装修"
                  onClick={() => handleQuickGo('/manage/user-page-builder')}
                >
                  <Palette className="size-4" />
                </Button>
              </SimpleTooltip>
              <SimpleTooltip
                content="OBS 场景编辑器"
                side="right"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={
                    pathname === '/manage/obs-scene-editor'
                      ? 'bg-brand-soft text-brand border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                      : ''
                  }
                  aria-label="OBS 场景编辑器"
                  onClick={() => handleQuickGo('/manage/obs-scene-editor')}
                >
                  <Clapperboard className="size-4" />
                </Button>
              </SimpleTooltip>
            </div>
          ) : (
            <div className="space-y-1 pt-0.5">
              <div className="grid grid-cols-2 gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  className={`justify-start px-2 ${
                    pathname === '/manage'
                      ? 'bg-brand-soft text-brand font-medium border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                      : 'border-border/60 bg-inset/50 hover:bg-muted/80'
                  }`}
                  onClick={() => handleQuickGo('/manage')}
                >
                  <LayoutDashboard className="size-3.5 shrink-0" />
                  <span className="truncate">面板</span>
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  className="justify-start px-2 border-border/60 bg-inset/50 hover:bg-muted/80 text-muted-foreground hover:text-foreground"
                  onClick={() => handleQuickGo('/manage/feedback')}
                >
                  <MessageSquare className="size-3.5 shrink-0" />
                  <span className="truncate">反馈</span>
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  className={`justify-start px-2 border ${
                    pathname === '/manage/user-page-builder'
                      ? 'bg-brand text-brand-foreground border-brand hover:bg-brand/90 hover:text-brand-foreground'
                      : 'bg-brand-soft text-brand border-brand/25 hover:bg-brand-tint hover:text-brand'
                  }`}
                  onClick={() => handleQuickGo('/manage/user-page-builder')}
                >
                  <Palette className="size-3.5 shrink-0" />
                  <span className="truncate">主页装修</span>
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  className={`justify-start px-2 ${
                    pathname === '/manage/obs-scene-editor'
                      ? 'bg-brand-soft text-brand font-medium border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                      : 'border-border/60 bg-inset/50 hover:bg-muted/80'
                  }`}
                  onClick={() => handleQuickGo('/manage/obs-scene-editor')}
                >
                  <Clapperboard className="size-3.5 shrink-0" />
                  <span className="truncate">OBS 场景</span>
                </Button>
              </div>
            </div>
          )
        ) : null}
      </div>

      {/* 可滚动导航分组 */}
      <ScrollArea className="flex-1 min-h-0">
        <nav
          aria-label="工作台导航"
          className={isCompact ? 'p-1.5 space-y-2' : 'p-2 space-y-2.5'}
        >
          {groups.map((group, groupIdx) => {
            const collapsible = workspace === 'streamer'
            const isExpanded = isCompact || !collapsible || expandedGroups.includes(group.id)

            return (
              <div
                key={group.id}
                className="space-y-0.5"
              >
                {isCompact && groupIdx > 0 ? (
                  <div className="h-px mx-2 my-1.5 bg-border/60" />
                ) : null}

                {!isCompact ? (
                  <div className="flex-between gap-1 px-1 pt-0.5 pb-1">
                    {collapsible ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="h-auto px-1 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-transparent gap-1"
                        aria-expanded={isExpanded}
                        onClick={() => toggleGroupExpanded(group.id)}
                      >
                        <ChevronRight
                          className={`size-3 transition-transform duration-150 ${
                            isExpanded ? 'rotate-90' : ''
                          }`}
                        />
                        <span>{group.label}</span>
                      </Button>
                    ) : (
                      <span className="px-1 text-[11px] font-medium text-muted-foreground">
                        {group.label}
                      </span>
                    )}

                    {group.id === 'danmaku' ? (
                      <SimpleTooltip
                        content="浏览器处于后台时定时器和 WebSocket 可能被休眠，建议保持页面在前台运行或搭配桌面客户端使用。"
                        side="right"
                      >
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="text-muted-foreground hover:text-foreground"
                          aria-label="弹幕实时功能运行说明"
                        >
                          <Info className="size-3" />
                        </Button>
                      </SimpleTooltip>
                    ) : null}
                  </div>
                ) : null}

                {isExpanded ? (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      const active = isNavItemActive(item.to)
                      const locked = Boolean(item.requiresBiliVerified && !isBiliVerified)
                      const isFav = favorites.includes(item.id)

                      const rowContent = (
                        <div
                          key={`${group.id}-${item.id}`}
                          className="group/nav flex items-center gap-0.5"
                        >
                          <Button
                            variant="ghost"
                            size={isCompact ? 'icon-sm' : 'sm'}
                            className={`flex-1 min-w-0 ${
                              isCompact ? 'justify-center px-0' : 'justify-start gap-2 px-2'
                            } ${
                              active
                                ? 'bg-brand-soft text-brand font-medium border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                                : 'text-foreground/90 hover:bg-muted/80 hover:text-foreground'
                            } ${locked ? 'opacity-55' : ''}`}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => handleNavClick(item)}
                          >
                            <Icon className="size-3.5 shrink-0" />
                            {!isCompact ? (
                              <span className="truncate flex-1 text-left">{item.label}</span>
                            ) : null}
                            {!isCompact &&
                            item.id === 'user-grants' &&
                            userUnclaimedGrantCount > 0 ? (
                              <Badge
                                variant="brand"
                                className="ml-auto px-1.5 py-0 text-[10px] leading-4"
                              >
                                {userUnclaimedGrantCount > 99 ? '99+' : userUnclaimedGrantCount}
                              </Badge>
                            ) : null}
                          </Button>

                          {!isCompact && workspace === 'streamer' && group.id !== 'favorites' ? (
                            <SimpleTooltip content={isFav ? '取消收藏' : '收藏到置顶分组'}>
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className={`shrink-0 transition-opacity ${
                                  isFav
                                    ? 'opacity-100 text-amber-500'
                                    : 'opacity-0 group-hover/nav:opacity-100 text-muted-foreground'
                                }`}
                                onClick={() => toggleFavorite(item.id)}
                                aria-label={isFav ? `取消收藏 ${item.label}` : `收藏 ${item.label}`}
                              >
                                <Star className={`size-3 ${isFav ? 'fill-current' : ''}`} />
                              </Button>
                            </SimpleTooltip>
                          ) : null}
                        </div>
                      )

                      return isCompact ? (
                        <SimpleTooltip
                          key={`${group.id}-${item.id}`}
                          content={locked ? `${item.label}（需先绑定 B 站身份码）` : item.label}
                          side="right"
                        >
                          {rowContent}
                        </SimpleTooltip>
                      ) : (
                        rowContent
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })}
        </nav>
      </ScrollArea>

      {/* 侧栏底部 4 快捷入口 */}
      <div
        className={`border-t border-border/70 py-2 flex flex-col gap-1.5 shrink-0 ${
          isCompact ? 'items-center px-1.5' : 'px-2.5'
        }`}
      >
        <SimpleTooltip
          content="下载桌面客户端"
          side="right"
          disabled={!isCompact}
        >
          <Button
            variant="outline"
            size={isCompact ? 'icon-sm' : 'xs'}
            className={isCompact ? 'justify-center' : 'w-full justify-between px-2.5'}
            aria-label={isCompact ? '桌面客户端' : undefined}
            onClick={() => handleQuickGo('/download')}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Monitor className="size-3.5 shrink-0 text-brand" />
              {!isCompact ? <span className="truncate">桌面客户端</span> : null}
            </span>
            {!isCompact ? <Download className="size-3 shrink-0 text-muted-foreground" /> : null}
          </Button>
        </SimpleTooltip>

        {!isCompact ? (
          <div className="grid grid-cols-3 gap-0.5">
            <Button
              variant="ghost"
              size="xs"
              className="px-1 text-muted-foreground hover:text-foreground"
              onClick={() => handleQuickGo('/docs')}
            >
              文档
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="px-1 text-muted-foreground hover:text-foreground"
              onClick={() => handleQuickGo('/manage/feedback')}
            >
              反馈
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="px-1 text-muted-foreground hover:text-foreground"
              onClick={() => handleQuickGo('/about')}
            >
              关于
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )

  const renderMainContent = () => {
    if (workspace === 'streamer' && account && !isEmailVerified) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <MailCheck className="size-5 text-brand" />
              <span>需要完成邮箱验证</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              当前账号（{account.email || '未绑定邮箱'}
              ）尚未完成邮箱验证。验证后即可解锁全部主播工作台功能。
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="brand"
                disabled={resendingEmail}
                onClick={() => void handleResendEmail()}
              >
                {resendingEmail ? '正在发送...' : '重新发送验证邮件'}
              </Button>
              <Button
                variant="outline"
                onClick={() => void navigate({ to: '/manage' })}
              >
                前往账号设置
              </Button>
            </div>
          </SurfaceCard>
        </div>
      )
    }

    if (workspace === 'user' && pathname === '/manage/user/forum' && !account?.id && !isDemoMode) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <UserCheck className="size-5 text-brand" />
              <span>需要登录 VTsuru 站内账号</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              查看在各个讨论区发布的主题与回复足迹需要登录站内主账号。
            </p>
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/login' })}
            >
              前往登录
            </Button>
          </SurfaceCard>
        </div>
      )
    }

    if (
      workspace === 'user' &&
      !biliAuth?.isAuthed &&
      pathname !== '/manage/user/qa' &&
      pathname !== '/manage/user/settings' &&
      pathname !== '/manage/user/forum'
    ) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <UserCheck className="size-5 text-brand" />
              <span>需要完成 B 站观众快捷认证</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              查看跨频道积分、待领礼物、订单及点播记录前，请先通过 B 站弹幕完成观众身份认证。
            </p>
            <Button
              variant="brand"
              onClick={() =>
                void navigate({ to: '/bili-auth', search: { redirect: location.href } })
              }
            >
              前往 B 站快捷认证
            </Button>
          </SurfaceCard>
        </div>
      )
    }

    return children
  }

  const shell = (
    <div
      data-scope="manage"
      className="min-h-screen h-screen flex flex-col overflow-hidden bg-background text-foreground"
    >
      {/* 精工化顶通栏 ManageTopBar（50px） */}
      <header className="h-[var(--vtsuru-header-height)] shrink-0 border-b border-border bg-card px-2.5 sm:px-3 flex-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="outline"
            size="icon-xs"
            className="md:hidden shrink-0"
            onClick={() => setMobileOpen(true)}
            aria-label="打开导航菜单"
          >
            <Menu className="size-4" />
          </Button>
          <SimpleTooltip content={collapsed ? '展开侧栏' : '收起侧栏'}>
            <Button
              variant="outline"
              size="icon-xs"
              className="hidden md:inline-flex shrink-0"
              onClick={toggleCollapsed}
              aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-3.5" />
              ) : (
                <PanelLeftClose className="size-3.5" />
              )}
            </Button>
          </SimpleTooltip>

          <Link
            to="/"
            className="flex items-center gap-2 shrink-0 no-underline text-foreground"
          >
            <VtsuruLogo className="size-[22px]" />
            <span className="hidden sm:inline text-[14px] font-bold tracking-tight whitespace-nowrap">
              VTSURU CENTER
            </span>
          </Link>

          <Badge
            variant="brand"
            size="sm"
            className="shrink-0"
          >
            {workspace === 'streamer' ? '主播后台' : '观众中心'}
          </Badge>

          {accountDisplayName ? (
            <span className="hidden lg:inline text-xs text-muted-foreground truncate max-w-28">
              / {accountDisplayName}
            </span>
          ) : null}

          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-foreground truncate min-w-0">
            <span className="text-muted-foreground font-normal">·</span>
            <span className="truncate">{pageTitle}</span>
          </span>

          {isDemoMode ? (
            <Badge
              variant="warning"
              size="xs"
              className="hidden sm:inline-flex shrink-0"
            >
              演示
            </Badge>
          ) : null}

          {impersonatingAs ? (
            <Badge
              variant="destructive"
              className="shrink-0 gap-1"
            >
              <AlertTriangle className="size-3" />
              代管模式: {impersonatingAs}
            </Badge>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <AssistantTrigger compact />
          <SimpleTooltip content="快捷跳转与命令面板 (Ctrl+K)">
            <Button
              variant="outline"
              size="xs"
              className="text-muted-foreground hover:text-foreground gap-1.5"
              aria-label="打开命令面板 (Ctrl+K)"
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="size-3.5" />
              <span className="hidden sm:inline">搜索</span>
              <kbd className="hidden lg:inline-flex h-4 select-none items-center rounded border border-border bg-muted px-1 font-mono text-[10px] font-medium text-muted-foreground">
                Ctrl+K
              </kbd>
            </Button>
          </SimpleTooltip>

          {/* 通知中心 Popover */}
          <Popover>
            <SimpleTooltip content="通知中心">
              <PopoverTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="relative"
                    aria-label="打开通知中心"
                  >
                    <Bell className="size-4" />
                    {unreadCount > 0 ? (
                      <span className="absolute top-1 right-1 size-1.5 rounded-full bg-brand" />
                    ) : null}
                  </Button>
                }
              />
            </SimpleTooltip>
            <PopoverContent
              align="end"
              className="w-80 p-0 overflow-hidden"
            >
              <PopoverHeader className="flex-row items-center justify-between border-b border-border px-3 py-2.5">
                <PopoverTitle className="text-xs font-semibold">
                  通知中心
                  {unreadCount > 0 ? (
                    <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                      ({unreadCount} 条未读)
                    </span>
                  ) : null}
                </PopoverTitle>
                {unreadCount > 0 ? (
                  <Button
                    variant="ghost"
                    size="xs"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={markAllNotificationsRead}
                  >
                    <CheckCheck className="size-3" />
                    全部已读
                  </Button>
                ) : null}
              </PopoverHeader>
              <div className="divide-y divide-border/70 max-h-72 overflow-y-auto scrollbar-thin">
                {notifications.map((item) => (
                  <div
                    key={item.id}
                    className={`px-3 py-2.5 space-y-1 transition-colors ${
                      item.read ? 'bg-popover' : 'bg-brand-soft/45'
                    }`}
                  >
                    <div className="flex-between gap-2">
                      <span className="text-xs font-medium text-foreground truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {item.time}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {item.detail}
                    </p>
                    {item.to ? (
                      <Button
                        variant="link"
                        size="xs"
                        className="h-auto p-0 text-[11px]"
                        onClick={() => void navigate({ to: item.to! })}
                      >
                        前往查看
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <SimpleTooltip content="使用文档">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="使用文档"
              onClick={() => void navigate({ to: '/docs' })}
            >
              <BookOpen className="size-4" />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip content={`主题：${themeLabel}（点击切换）`}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={cycleTheme}
              aria-label={`切换主题，当前 ${themeLabel}`}
            >
              <ThemeIcon className="size-4" />
            </Button>
          </SimpleTooltip>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="xs"
                  className="gap-1.5 px-1.5"
                >
                  <Avatar className="size-5">
                    {account?.avatarUrl ? (
                      <AvatarImage
                        src={account.avatarUrl}
                        alt={account.name}
                      />
                    ) : null}
                    <AvatarFallback className="text-[10px]">
                      {(accountDisplayName || 'VT').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden md:inline max-w-24 truncate">
                    {accountDisplayName || '未命名'}
                  </span>
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              className="w-48"
            >
              <DropdownMenuItem onClick={() => void navigate({ to: '/manage' })}>
                主播控制台
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void navigate({ to: '/manage/user/points' })}>
                观众个人中心
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void navigate({ to: '/live-dashboard' })}>
                打开实时播控台
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {isDemoMode ? (
                <DropdownMenuItem onClick={exitDemoMode}>退出演示模式</DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onClick={logout}
                className="text-destructive"
              >
                <LogOut className="size-3.5 mr-1.5" />
                退出登录
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {workspace === 'streamer' ? (
            <SimpleTooltip content="在新标签页查看公开展示页">
              <Button
                variant="outline"
                size="xs"
                onClick={() => window.open(publicPageHref, '_blank', 'noopener,noreferrer')}
              >
                <ExternalLink className="size-3.5" />
                <span className="hidden sm:inline">回到展示页</span>
              </Button>
            </SimpleTooltip>
          ) : null}
        </div>
      </header>

      {/* 主体：侧栏 + 内容画布 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-border transition-[width] duration-150 ${
            collapsed ? 'w-[56px]' : 'w-[196px]'
          }`}
        >
          {renderSidebarContent(collapsed, false)}
        </aside>

        <Sheet
          open={mobileOpen}
          onOpenChange={setMobileOpen}
        >
          <SheetContent
            side="left"
            className="p-0 w-[248px]"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>工作台菜单</SheetTitle>
            </SheetHeader>
            {renderSidebarContent(false, true)}
          </SheetContent>
        </Sheet>

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {isDemoMode ? (
            <Alert className="rounded-none border-x-0 border-t-0 bg-amber-500/8 py-1.5 px-4 shrink-0">
              <AlertTitle className="text-xs font-medium flex-between gap-2">
                <span>当前处于本地演示模式（无需后端连接，数据保存在本地会话）</span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={exitDemoMode}
                >
                  切换真实登录
                </Button>
              </AlertTitle>
              <AlertDescription className="sr-only">演示模式提示</AlertDescription>
            </Alert>
          ) : null}

          <div
            className={
              isFullbleed
                ? 'flex-1 min-h-0 overflow-hidden'
                : 'flex-1 min-h-0 overflow-y-auto scrollbar-thin'
            }
          >
            {isFullbleed ? (
              renderMainContent()
            ) : (
              <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">{renderMainContent()}</div>
            )}
          </div>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        isBiliVerified={isBiliVerified}
        publicPageHref={publicPageHref}
      />
    </div>
  )

  return (
    <AssistantHost
      identity={
        account && !isDemoMode && !impersonatingAs && !('as' in location.search)
          ? `${account.id}:${authRevision}`
          : null
      }
      path={pathname}
      label={pageTitle ?? '管理后台'}
    >
      {shell}
    </AssistantHost>
  )
}
