import { Link, useLocation, useNavigate } from '@tanstack/react-router'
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
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  Spin,
  StatusBadge,
  SurfaceCard,
  toast,
} from '@vtsuru/ui'
import {
  AlertTriangle,
  ExternalLink,
  LogOut,
  MailCheck,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Star,
  Sun,
  UserCheck,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { studioPost } from '../auth/account'
import { useStudioTheme } from '../auth/theme'
import { useAccount } from '../auth/useAccount'
import { ManageAuthGate } from './ManageAuthGate'
import {
  findNavTitleByPath,
  FOOTER_LINKS,
  STREAMER_NAV_GROUPS,
  STREAMER_TOP_ACTIONS,
  USER_NAV_GROUPS,
  type ManageNavGroup,
  type ManageNavItem,
  type ManageWorkspaceKind,
} from './navigation'

const KEY_FAVORITES = 'vtsuru:studio:favorite-nav'
const KEY_COLLAPSED = 'vtsuru:studio:sider-collapsed'

const FULLBLEED_PATHS = new Set(['/manage/obs-scene-editor', '/manage/user-page-builder'])

export interface ManageLayoutProps {
  children: ReactNode
}

export function ManageLayout({ children }: ManageLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { account, biliAuth, isLoading, isDemoMode, impersonatingAs, logout, exitDemoMode } =
    useAccount()
  const { mode, cycleTheme } = useStudioTheme()

  const [collapsed, setCollapsed] = useState<boolean>(() => readLocalPref(KEY_COLLAPSED, false))
  const [mobileOpen, setMobileOpen] = useState(false)
  const [favorites, setFavorites] = useState<string[]>(() =>
    readLocalPref<string[]>(KEY_FAVORITES, ['manage-song-list', 'manage-question-box']),
  )
  const [resendingEmail, setResendingEmail] = useState(false)

  const pathname = location.pathname
  const workspace: ManageWorkspaceKind = pathname.startsWith('/manage/user') ? 'user' : 'streamer'
  const isFullbleed = FULLBLEED_PATHS.has(pathname)

  if (isLoading) {
    return (
      <div className="min-h-screen flex-center bg-background">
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

  const handleResendEmail = async () => {
    setResendingEmail(true)
    try {
      await studioPost('/api/account/send-verify-email')
      toast.success('验证邮件已发送，请查收邮箱')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发送失败，请稍后重试')
    } finally {
      setResendingEmail(false)
    }
  }

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full bg-card">
      <div className="p-3 border-b border-border/70 space-y-2.5">
        <div className="flex-between gap-2">
          <Link
            to="/"
            className="flex items-center gap-2 min-w-0"
          >
            <span className="size-7 rounded-md bg-[var(--brand)] text-white flex-center font-bold text-xs shrink-0">
              VT
            </span>
            {!isCompact ? (
              <span className="font-semibold text-sm text-foreground truncate">VTsuru Studio</span>
            ) : null}
          </Link>
          {!isCompact ? (
            <StatusBadge tone={isDemoMode ? 'warning' : 'success'}>
              {isDemoMode ? '演示' : '在线'}
            </StatusBadge>
          ) : null}
        </div>

        {!isCompact ? (
          <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
            <Button
              variant={workspace === 'streamer' ? 'default' : 'ghost'}
              className="w-full"
              onClick={() => {
                void navigate({ to: '/manage' })
                setMobileOpen(false)
              }}
            >
              主播后台
            </Button>
            <Button
              variant={workspace === 'user' ? 'default' : 'ghost'}
              className="w-full"
              onClick={() => {
                void navigate({ to: '/manage/user/points' })
                setMobileOpen(false)
              }}
            >
              观众中心
            </Button>
          </div>
        ) : null}

        {workspace === 'streamer' && !isCompact ? (
          <div className="space-y-1">
            {STREAMER_TOP_ACTIONS.map((action) => {
              const Icon = action.icon
              const active = pathname === action.to
              return (
                <Button
                  key={action.id}
                  variant={active ? 'secondary' : 'ghost'}
                  className="w-full justify-start gap-2"
                  onClick={() => handleNavClick(action)}
                >
                  <Icon className="size-3.5 shrink-0 text-[var(--brand)]" />
                  <span className="truncate">{action.label}</span>
                </Button>
              )
            })}
          </div>
        ) : null}
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <nav
          aria-label="工作台导航"
          className="p-2 space-y-4"
        >
          {groups.map((group) => (
            <div
              key={group.id}
              className="space-y-1"
            >
              {!isCompact ? (
                <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                  {group.label}
                </div>
              ) : null}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active =
                    pathname === item.to ||
                    (item.to !== '/manage' && pathname.startsWith(`${item.to}/`))
                  const locked = Boolean(item.requiresBiliVerified && !isBiliVerified)
                  const isFav = favorites.includes(item.id)

                  const buttonNode = (
                    <div
                      key={`${group.id}-${item.id}`}
                      className="group flex items-center gap-0.5"
                    >
                      <Button
                        variant={active ? 'secondary' : 'ghost'}
                        className={`flex-1 min-w-0 ${isCompact ? 'justify-center px-0' : 'justify-start gap-2'} ${
                          locked ? 'opacity-55' : ''
                        }`}
                        onClick={() => handleNavClick(item)}
                      >
                        <Icon className="size-3.5 shrink-0" />
                        {!isCompact ? <span className="truncate">{item.label}</span> : null}
                      </Button>
                      {!isCompact && workspace === 'streamer' && group.id !== 'favorites' ? (
                        <SimpleTooltip content={isFav ? '取消收藏' : '收藏到置顶分组'}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className={`shrink-0 transition-opacity ${
                              isFav
                                ? 'opacity-100 text-amber-500'
                                : 'opacity-0 group-hover:opacity-100'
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
                      content={item.label}
                      side="right"
                    >
                      {buttonNode}
                    </SimpleTooltip>
                  ) : (
                    buttonNode
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
      </ScrollArea>

      <div className="p-2 border-t border-border/70">
        {!isCompact ? (
          <div className="grid grid-cols-2 gap-1">
            {FOOTER_LINKS.map((item) => {
              const Icon = item.icon
              return (
                <Button
                  key={item.to}
                  variant="ghost"
                  className="justify-start gap-1.5 text-muted-foreground"
                  onClick={() => {
                    void navigate({ to: item.to })
                    setMobileOpen(false)
                  }}
                >
                  <Icon className="size-3 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Button>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )

  const pageTitle = findNavTitleByPath(pathname)
  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor
  const themeLabel = mode === 'dark' ? '深色模式' : mode === 'light' ? '浅色模式' : '跟随系统'
  const publicPageHref = account?.name ? `/@${encodeURIComponent(account.name)}` : '/@demo'

  const renderMainContent = () => {
    if (workspace === 'streamer' && account && !isEmailVerified) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <MailCheck className="size-5 text-[var(--brand)]" />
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

    if (
      workspace === 'user' &&
      !biliAuth?.isAuthed &&
      pathname !== '/manage/user/qa' &&
      pathname !== '/manage/user/settings'
    ) {
      return (
        <div className="max-w-lg mx-auto py-12 px-4">
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <UserCheck className="size-5 text-[var(--brand)]" />
              <span>需要完成 B 站观众快捷认证</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              查看跨频道积分、待领礼物、订单及点播记录前，请先通过 B 站弹幕完成观众身份认证。
            </p>
            <Button
              variant="brand"
              onClick={() => void navigate({ to: '/bili-auth' })}
            >
              前往 B 站快捷认证
            </Button>
          </SurfaceCard>
        </div>
      )
    }

    return children
  }

  return (
    <div className="min-h-screen h-screen flex overflow-hidden bg-background text-foreground">
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-border transition-[width] duration-150 ${
          collapsed ? 'w-14' : 'w-60'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      <Sheet
        open={mobileOpen}
        onOpenChange={setMobileOpen}
      >
        <SheetContent
          side="left"
          className="p-0 w-64"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>工作台菜单</SheetTitle>
          </SheetHeader>
          {renderSidebarContent(false)}
        </SheetContent>
      </Sheet>

      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="h-12 shrink-0 border-b border-border/70 bg-card/80 backdrop-blur-sm px-3 md:px-4 flex-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="打开导航菜单"
            >
              <Menu className="size-4" />
            </Button>
            <SimpleTooltip content={collapsed ? '展开侧边栏' : '收起侧边栏'}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden md:inline-flex"
                onClick={toggleCollapsed}
                aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" />
                ) : (
                  <PanelLeftClose className="size-4" />
                )}
              </Button>
            </SimpleTooltip>
            <Separator
              orientation="vertical"
              className="h-4"
            />
            <span className="text-xs font-medium text-foreground truncate">{pageTitle}</span>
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
            {workspace === 'streamer' ? (
              <SimpleTooltip content="在新标签页查看公开主页">
                <Button
                  variant="outline"
                  onClick={() => window.open(publicPageHref, '_blank', 'noopener,noreferrer')}
                >
                  <ExternalLink className="size-3.5" />
                  <span className="hidden sm:inline">公开主页</span>
                </Button>
              </SimpleTooltip>
            ) : null}

            <SimpleTooltip content={`主题：${themeLabel}（点击切换）`}>
              <Button
                variant="ghost"
                size="icon-sm"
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
                    className="gap-2 px-2"
                  >
                    <Avatar className="size-6">
                      {account?.avatarUrl ? (
                        <AvatarImage
                          src={account.avatarUrl}
                          alt={account.name}
                        />
                      ) : null}
                      <AvatarFallback className="text-[11px]">
                        {(account?.name || biliAuth?.name || 'VT').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden sm:inline text-xs font-medium max-w-28 truncate">
                      {account?.name || biliAuth?.name || '未命名'}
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
          </div>
        </header>

        {isDemoMode ? (
          <Alert className="rounded-none border-x-0 border-t-0 bg-amber-500/8 py-2 px-4">
            <AlertTitle className="text-xs font-medium flex-between gap-2">
              <span>当前处于本地演示模式（无需后端连接，数据保存在本地会话）</span>
              <Button
                variant="ghost"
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
  )
}
