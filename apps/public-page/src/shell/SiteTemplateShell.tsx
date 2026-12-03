import './surfaces.css'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getSiteTemplate, type ResolvedPageBackground } from '@vtsuru/scene-core/user-page'
import { acquireGoogleFont } from '@vtsuru/shared'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  cn,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
  toast,
  VtsuruLogo,
} from '@vtsuru/ui'
import {
  Calendar,
  ExternalLink,
  FileText,
  Gift,
  Heart,
  Home,
  IdCard,
  LogIn,
  Menu,
  MessageCircleQuestion,
  MessagesSquare,
  Moon,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Sparkles,
  Sun,
  Terminal,
  Trophy,
  Users,
  Video,
} from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'

import { toggleFollowStreamer } from '../api/public-mutations'
import { ImmersiveReturnDock } from '../components/ImmersiveReturnDock'
import { useFanCardEntry } from '../components/useFanCardEntry'
import { type PublicNavItem, usePublicPage } from '../context/public-page-context'
import { useViewerAuth } from '../context/viewer-auth'
import { inspectCustomCssAsync } from '../sandbox/css-guard'
import { usePublicSeo } from './use-public-seo'

function renderNavIcon(iconName: string): ReactNode {
  const className = 'nav-item__icon size-3.5 shrink-0'
  switch (iconName) {
    case 'home':
      return <Home className={className} />
    case 'music':
      return <Music className={className} />
    case 'message-circle-question':
      return <MessageCircleQuestion className={className} />
    case 'calendar':
      return <Calendar className={className} />
    case 'gift':
      return <Gift className={className} />
    case 'trophy':
      return <Trophy className={className} />
    case 'users':
      return <Users className={className} />
    case 'video':
      return <Video className={className} />
    case 'messages-square':
      return <MessagesSquare className={className} />
    case 'file-text':
      return <FileText className={className} />
    default:
      return <Sparkles className={className} />
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatClock(): string {
  const now = new Date()
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
}

function backgroundClasses(background: ResolvedPageBackground | null): string {
  if (!background) return ''
  return cn(
    'bg-host',
    background.blurMode === 'background' && 'bg-blur',
    background.blurMode === 'glass' && 'glass',
  )
}

function PageBackground() {
  return (
    <div
      className="page-root__background"
      aria-hidden="true"
    >
      <div className="page-root__bg-layer" />
      <div className="page-root__scrim-layer" />
    </div>
  )
}

function PublicPageContent({
  background,
  backgroundStyle,
  blockPage,
  className,
  children,
}: {
  background: ResolvedPageBackground | null
  backgroundStyle: Record<string, string>
  blockPage: boolean
  className: string
  children: ReactNode
}) {
  const { blockThemeCssVars } = usePublicPage()
  return (
    <main
      data-host="public-page"
      className={cn(
        'content-layout-container viewer-page-content relative isolate min-w-0 flex-1',
        className,
        background && 'content-bg-host',
        backgroundClasses(background),
      )}
      style={background ? (backgroundStyle as CSSProperties) : undefined}
    >
      {background && <PageBackground />}
      <div
        style={blockThemeCssVars as CSSProperties | undefined}
        className={cn(
          'viewer-scroll relative mx-auto w-full min-w-0',
          blockPage
            ? 'max-w-[var(--vtsuru-page-max-width,820px)]'
            : 'max-w-[var(--vtsuru-page-max-width,1080px)]',
        )}
      >
        {children}
      </div>
    </main>
  )
}

export interface SiteTemplateShellProps {
  children: ReactNode
}

export function SiteTemplateShell({ children }: SiteTemplateShellProps) {
  const {
    userInfo,
    biliInfo,
    pagesSettings,
    routePrefix,
    activePageConfig,
    activeMenuKey,
    templateId,
    shellMode,
    isDark,
    themeLocked,
    toggleDark,
    mergedTheme,
    resolvedBg,
    bgCssVars,
    navItems,
    navigateTo,
    isDemoFallback,
  } = usePublicPage()

  const { viewer, isAuthed, isSiteLoggedIn, openAuthDialog } = useViewerAuth()
  const queryClient = useQueryClient()

  usePublicSeo()
  const fanCard = useFanCardEntry()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [clockText, setClockText] = useState(formatClock)
  const [optimisticFollowing, setOptimisticFollowing] = useState<boolean | null>(null)

  const isFollowing = optimisticFollowing ?? Boolean(userInfo.isFollowing)

  const followMutation = useMutation({
    mutationFn: (nextFollow: boolean) =>
      toggleFollowStreamer({
        targetId: userInfo.id,
        follow: nextFollow,
        isDemo: isDemoFallback,
      }),
    onSuccess: (_data, nextFollow) => {
      setOptimisticFollowing(nextFollow)
      toast.success(nextFollow ? '已关注主播' : '已取消关注')
      if (!isDemoFallback) {
        void queryClient.invalidateQueries({ queryKey: ['public-page', 'bootstrap'] })
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : '操作失败')
    },
  })

  const handleFollowClick = () => {
    if (!isSiteLoggedIn) {
      openAuthDialog()
      return
    }
    followMutation.mutate(!isFollowing)
  }

  const isImmersive =
    activePageConfig?.mode === 'custom' && activePageConfig.custom?.immersive === true

  // 1. Load user & template Google Fonts
  const templateDef = getSiteTemplate(templateId)
  const blockFontFamily =
    activePageConfig?.mode === 'block' ? activePageConfig.block?.theme?.fontFamily : undefined
  useEffect(() => {
    const families = new Set([
      ...(templateDef.accentFonts ?? []),
      mergedTheme.fontFamily?.trim(),
      blockFontFamily?.trim(),
    ])
    const cleanups: Array<() => void> = []
    for (const family of families) {
      if (!family) continue
      const release = acquireGoogleFont(family)
      if (typeof release === 'function') {
        cleanups.push(release)
      }
    }
    return () => {
      for (const fn of cleanups) fn()
    }
  }, [mergedTheme.fontFamily, blockFontFamily, templateDef])

  // 2. Inject validated userPagesSettings.customCss asynchronously via lazy css-tree
  useEffect(() => {
    const rawCss = pagesSettings.customCss?.trim() ?? ''
    if (!rawCss) return
    let cancelled = false
    let styleEl: HTMLStyleElement | null = null

    void inspectCustomCssAsync(rawCss).then((result) => {
      if (cancelled || result.issues.length > 0 || !result.css) return
      styleEl = document.createElement('style')
      styleEl.dataset.vtsuruUserCustomCss = 'true'
      styleEl.textContent = result.css
      document.head.appendChild(styleEl)
    })

    return () => {
      cancelled = true
      styleEl?.remove()
    }
  }, [pagesSettings.customCss])

  // 3. OS Desktop clock ticker
  useEffect(() => {
    if (shellMode !== 'os-desktop') return
    const timer = window.setInterval(() => {
      setClockText(formatClock())
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [shellMode])

  const displayName = userInfo.streamerInfo?.name || biliInfo?.name || userInfo.name
  const avatarUrl = userInfo.streamerInfo?.faceUrl || userInfo.faceUrl || biliInfo?.face || ''
  const isStreaming = userInfo.streamerInfo?.isStreaming === true
  const liveRoomUrl = userInfo.biliRoomId ? `https://live.bilibili.com/${userInfo.biliRoomId}` : ''
  const currentNavLabel = navItems.find((n) => n.key === activeMenuKey)?.label ?? '主页'

  const rootBackground = resolvedBg && (resolvedBg.coverSidebar || isImmersive) ? resolvedBg : null
  const contentBackground = resolvedBg && !rootBackground ? resolvedBg : null
  const rootBackgroundClassName = backgroundClasses(rootBackground)
  const rootStyle = rootBackground ? (bgCssVars as CSSProperties) : undefined

  const handleNavClick = (item: PublicNavItem) => {
    setMobileMenuOpen(false)
    navigateTo(item.path.slice(routePrefix.length))
  }

  const fanCardButton = fanCard.enabled && (
    <Button
      variant="outline"
      size="xs"
      aria-label="粉丝名片"
      onClick={fanCard.open}
    >
      <IdCard />
      <span className="hidden sm:inline">粉丝名片</span>
    </Button>
  )

  const themeToggleBtn = (
    <SimpleTooltip
      content={themeLocked ? '当前页面已锁定主题模式' : isDark ? '切换浅色模式' : '切换深色模式'}
    >
      <span className="inline-flex">
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={themeLocked}
          aria-label={isDark ? '切换浅色模式' : '切换深色模式'}
          onClick={toggleDark}
        >
          {isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
        </Button>
      </span>
    </SimpleTooltip>
  )

  const viewerAuthButton = (compact = false) =>
    isAuthed && viewer ? (
      <SimpleTooltip content={`当前已认证：${viewer.name}`}>
        <Button
          variant="outline"
          size="xs"
          onClick={openAuthDialog}
          className="max-w-[140px] gap-1.5"
        >
          <Avatar className="size-4 shrink-0">
            {viewer.face && (
              <AvatarImage
                src={viewer.face}
                alt={viewer.name}
              />
            )}
            <AvatarFallback className="text-[9px]">
              {viewer.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {!compact && <span className="truncate">{viewer.name}</span>}
        </Button>
      </SimpleTooltip>
    ) : (
      <Button
        variant="outline"
        size="xs"
        onClick={openAuthDialog}
        className="gap-1"
      >
        <LogIn className="size-3.5" />
        {!compact && <span>观众认证</span>}
      </Button>
    )

  const followBtn = (
    <Button
      variant={isFollowing ? 'secondary' : 'default'}
      size="xs"
      disabled={followMutation.isPending}
      onClick={handleFollowClick}
      className="hidden gap-1 lg:inline-flex"
    >
      <Heart className={`size-3.5 ${isFollowing ? 'fill-primary text-primary' : ''}`} />
      <span>{isFollowing ? '已关注' : '关注'}</span>
    </Button>
  )

  const svgFilterDefs = (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed h-0 w-0 overflow-hidden opacity-0"
    >
      <defs>
        <filter
          id="vtsuru-liquid-refract"
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.018"
            numOctaves={2}
            seed={7}
            result="noise"
          />
          <feGaussianBlur
            in="noise"
            stdDeviation="1.4"
            result="softNoise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softNoise"
            scale={8}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="vtsuru-paper-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves={3}
            stitchTiles="stitch"
          />
          <feColorMatrix
            type="saturate"
            values="0"
          />
        </filter>
      </defs>
    </svg>
  )

  const pageFooter = (
    <footer className="mx-auto mt-10 flex w-full max-w-[var(--vtsuru-page-max-width,1080px)] min-w-0 flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-[11px] text-muted-foreground">
      <div className="flex min-w-0 items-center gap-2">
        <VtsuruLogo size={14} />
        <span className="truncate">
          {displayName} (@{userInfo.name}) · VTsuru 公开展示页
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {liveRoomUrl && (
          <a
            href={liveRoomUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-muted-foreground no-underline hover:text-primary"
          >
            <span>B站直播间</span>
            <ExternalLink className="size-3" />
          </a>
        )}
        {isDemoFallback && <span>演示数据预览</span>}
      </div>
    </footer>
  )

  const mobileDrawer = (
    <Sheet
      open={mobileMenuOpen}
      onOpenChange={setMobileMenuOpen}
    >
      <SheetContent
        side="left"
        className="flex w-72 max-w-[85vw] flex-col p-0"
      >
        <SheetHeader className="border-b border-border px-4 py-3 text-left">
          <SheetTitle className="flex items-center gap-2.5 text-sm">
            <Avatar className="size-8 shrink-0 border border-border">
              {avatarUrl && (
                <AvatarImage
                  src={avatarUrl}
                  alt={displayName}
                />
              )}
              <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate font-semibold text-foreground">{displayName}</div>
              <div className="truncate text-[11px] font-normal text-muted-foreground">
                @{userInfo.name}
              </div>
            </div>
          </SheetTitle>
        </SheetHeader>

        <ScrollArea className="flex-1 p-3">
          <div className="mb-3 flex items-center justify-between gap-2 rounded-[var(--radius)] border border-border bg-muted/40 p-2.5">
            <Button
              variant={isFollowing ? 'secondary' : 'default'}
              size="xs"
              disabled={followMutation.isPending}
              onClick={handleFollowClick}
              className="gap-1"
            >
              <Heart className={`size-3.5 ${isFollowing ? 'fill-primary text-primary' : ''}`} />
              <span>{isFollowing ? '已关注' : '关注主播'}</span>
            </Button>
            {isStreaming && (
              <Badge
                variant="default"
                className="gap-1.5"
              >
                <span className="vtsuru-live-dot" />
                <span>LIVE</span>
              </Badge>
            )}
          </div>

          <nav
            className="flex flex-col gap-1"
            aria-label="移动端页面导航"
          >
            {navItems.map((item) => {
              const active = activeMenuKey === item.key
              return (
                <Button
                  key={item.key}
                  variant={active ? 'default' : 'ghost'}
                  className={cn(
                    'nav-item w-full justify-start gap-2.5',
                    active && 'nav-item--active',
                  )}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNavClick(item)}
                >
                  {renderNavIcon(item.iconName)}
                  <span className="nav-item__label truncate">{item.label}</span>
                </Button>
              )
            })}
          </nav>
        </ScrollArea>

        <div className="space-y-2 border-t border-border p-3">
          <div className="flex items-center justify-between gap-2">
            {viewerAuthButton(false)}
            {fanCardButton}
            {themeToggleBtn}
          </div>
          {liveRoomUrl && (
            <a
              href={liveRoomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border bg-card px-3 py-2 text-xs font-medium text-foreground no-underline transition-colors hover:bg-muted"
            >
              <Radio className="size-3.5 text-primary" />
              <span>前往 B站直播间</span>
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )

  if (isImmersive) {
    return (
      <div
        data-site-template={templateId}
        data-shell-mode={shellMode}
        className={`page-root page-root--immersive relative min-h-screen w-full overflow-x-clip ${rootBackgroundClassName}`}
        style={rootStyle}
      >
        {svgFilterDefs}
        {rootBackground && <PageBackground />}
        <main
          data-host="public-page"
          className="relative z-10 min-h-screen w-full min-w-0"
        >
          {children}
        </main>
        <ImmersiveReturnDock />
        {fanCard.dialog}
      </div>
    )
  }

  return (
    <div
      data-site-template={templateId}
      data-shell-mode={shellMode}
      className={`page-root relative flex min-h-screen w-full flex-col overflow-x-clip ${rootBackgroundClassName}`}
      style={rootStyle}
    >
      {svgFilterDefs}
      {rootBackground && <PageBackground />}

      {/* ==================== 1. CLASSIC-SIDEBAR SHELL ==================== */}
      {shellMode === 'classic-sidebar' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="layout-header layout-header__inner sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-border bg-card/85 px-3 backdrop-blur-md md:px-4">
            <div className="layout-header__left flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon-xs"
                className="md:hidden"
                aria-label="打开导航菜单"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="size-4" />
              </Button>
              <Button
                variant="ghost"
                className="layout-header__logo min-w-0 justify-start gap-2 px-1.5"
                onClick={() => navigateTo('')}
              >
                <VtsuruLogo size={20} />
                <span className="hidden text-xs font-bold tracking-wide text-foreground sm:inline">
                  VTSURU
                </span>
              </Button>
              <Separator
                orientation="vertical"
                className="hidden h-4 sm:block"
              />
              <Button
                variant="ghost"
                className="min-w-0 justify-start gap-2 px-1.5"
                onClick={() => navigateTo('')}
              >
                <Avatar className="size-6 shrink-0 border border-border">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback className="text-[10px]">
                    {displayName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-xs font-semibold text-foreground sm:text-sm">
                  {displayName}
                </span>
              </Button>
              <span className="page-title hidden text-xs text-muted-foreground lg:inline">
                / {currentNavLabel}
              </span>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="hidden gap-1.5 sm:inline-flex"
                >
                  <span className="vtsuru-live-dot" />
                  <span>LIVE</span>
                </Badge>
              )}
              {isDemoFallback && (
                <Badge
                  variant="outline"
                  className="hidden md:inline-flex"
                >
                  演示模式
                </Badge>
              )}
            </div>

            <div className="layout-header__right flex shrink-0 items-center gap-1.5">
              {followBtn}
              {fanCardButton}
              <span className="hidden sm:inline-flex">{viewerAuthButton(false)}</span>
              {liveRoomUrl && (
                <a
                  href={liveRoomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden h-7 items-center gap-1 rounded-[var(--radius)] border border-border bg-background/80 px-2.5 text-xs font-medium text-foreground no-underline transition-colors hover:bg-muted md:inline-flex"
                >
                  <span>直播间</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
              {themeToggleBtn}
            </div>
          </header>

          <div className="main-layout-body flex min-w-0 flex-1">
            <aside
              className={`user-sider sticky top-12 hidden h-[calc(100dvh-3rem)] shrink-0 flex-col border-r border-border bg-card/75 backdrop-blur-md md:flex ${
                sidebarCollapsed ? 'collapsed w-14' : 'w-[180px]'
              }`}
            >
              <div className="sider-top flex items-center justify-end p-1.5">
                <SimpleTooltip content={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="sider-collapse-btn"
                    aria-label={sidebarCollapsed ? '展开侧栏' : '收起侧栏'}
                    onClick={() => setSidebarCollapsed((c) => !c)}
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="size-3.5" />
                    ) : (
                      <PanelLeftClose className="size-3.5" />
                    )}
                  </Button>
                </SimpleTooltip>
              </div>
              <div className="sider-profile flex flex-col items-center gap-2 px-2 pb-3">
                <Avatar
                  className={cn(
                    'sider-avatar rounded-full border border-border',
                    sidebarCollapsed ? 'size-8' : 'size-11',
                  )}
                >
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback>{displayName.slice(0, 1)}</AvatarFallback>
                </Avatar>
                {!sidebarCollapsed && (
                  <>
                    <span className="max-w-full truncate text-sm font-semibold">{displayName}</span>
                    {fanCard.enabled && (
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={fanCard.open}
                        className="max-w-full"
                      >
                        <IdCard /> 递交粉丝名片
                      </Button>
                    )}
                  </>
                )}
              </div>
              <ScrollArea className="sider-scroll flex-1 p-2">
                <nav
                  className="sider-nav flex flex-col gap-1"
                  aria-label="侧栏导航"
                >
                  {navItems.map((item) => {
                    const active = activeMenuKey === item.key
                    return (
                      <SimpleTooltip
                        key={item.key}
                        content={sidebarCollapsed ? item.label : ''}
                      >
                        <Button
                          variant={active ? 'default' : 'ghost'}
                          aria-current={active ? 'page' : undefined}
                          aria-label={sidebarCollapsed ? item.label : undefined}
                          className={`nav-item w-full ${active ? 'nav-item--active' : ''} ${
                            sidebarCollapsed ? 'justify-center px-0' : 'justify-start gap-2'
                          }`}
                          onClick={() => handleNavClick(item)}
                        >
                          {renderNavIcon(item.iconName)}
                          {!sidebarCollapsed && (
                            <span className="nav-item__label truncate">{item.label}</span>
                          )}
                        </Button>
                      </SimpleTooltip>
                    )
                  })}
                </nav>
              </ScrollArea>
              {!sidebarCollapsed && (
                <>
                  <Separator />
                  <div className="truncate px-3 py-2.5 text-[11px] text-muted-foreground">
                    @{userInfo.name} · VTsuru
                  </div>
                </>
              )}
            </aside>

            <PublicPageContent
              background={contentBackground}
              backgroundStyle={bgCssVars}
              className="p-3 sm:p-5"
              blockPage={activePageConfig?.mode === 'block'}
            >
              {children}
              {pageFooter}
            </PublicPageContent>
          </div>
        </div>
      )}

      {/* ==================== 2. TOP-BAR SHELL (HUD / ZINE / BRUTALIST) ==================== */}
      {shellMode === 'top-bar' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header
            className={`layout-header sticky top-0 z-30 backdrop-blur-md site-topbar--${templateId} ${
              templateId === 'raw-brutalist' ? '' : 'bg-card/85'
            }`}
          >
            <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="lg:hidden"
                  aria-label="打开导航菜单"
                  onClick={() => setMobileMenuOpen(true)}
                >
                  <Menu className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="h-auto min-w-0 justify-start gap-2 px-1.5 py-1 text-left"
                  onClick={() => navigateTo('')}
                >
                  <Avatar
                    className={`size-7 shrink-0 border border-border ${
                      templateId === 'editorial-zine' || templateId === 'raw-brutalist'
                        ? 'rounded-none'
                        : ''
                    }`}
                  >
                    {avatarUrl && (
                      <AvatarImage
                        src={avatarUrl}
                        alt={displayName}
                      />
                    )}
                    <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[10px] tracking-widest text-muted-foreground uppercase ${
                        templateId === 'broadcast-hud' ? 'font-mono' : ''
                      }`}
                    >
                      {templateId === 'broadcast-hud'
                        ? `CH // @${userInfo.name}`
                        : templateId === 'raw-brutalist'
                          ? `POSTER // @${userInfo.name}`
                          : `ISSUE // @${userInfo.name}`}
                    </div>
                    <div
                      className={`truncate text-xs font-semibold text-foreground ${
                        templateId === 'raw-brutalist' ? 'font-extrabold uppercase' : ''
                      }`}
                    >
                      {displayName}
                    </div>
                  </div>
                </Button>
                {isStreaming && (
                  <Badge
                    variant="default"
                    className="hidden gap-1.5 sm:inline-flex"
                  >
                    <span className="vtsuru-live-dot" />
                    <span>LIVE</span>
                  </Badge>
                )}
              </div>

              <nav
                className="no-scrollbar hidden min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto lg:flex"
                aria-label="顶部导航"
              >
                {navItems.map((item, idx) => {
                  const active = activeMenuKey === item.key
                  const zineCls =
                    templateId === 'editorial-zine'
                      ? `rounded-none border-b-2 ${
                          active
                            ? 'border-primary bg-transparent text-foreground font-semibold hover:bg-transparent'
                            : 'border-transparent bg-transparent hover:bg-transparent'
                        }`
                      : ''
                  const brutalCls =
                    templateId === 'raw-brutalist'
                      ? `rounded-none font-mono font-bold border ${
                          active
                            ? 'border-foreground bg-primary text-primary-foreground shadow-[2px_2px_0_var(--foreground)]'
                            : 'border-transparent'
                        }`
                      : ''
                  const hudCls =
                    templateId === 'broadcast-hud'
                      ? `rounded-[2px] font-mono ${
                          active ? 'shadow-[inset_0_-2px_0_var(--primary)]' : ''
                        }`
                      : ''

                  return (
                    <Button
                      key={item.key}
                      variant={
                        templateId === 'editorial-zine' ? 'ghost' : active ? 'default' : 'ghost'
                      }
                      size="sm"
                      aria-current={active ? 'page' : undefined}
                      className={`nav-item shrink-0 gap-1.5 ${zineCls} ${brutalCls} ${hudCls}`}
                      onClick={() => handleNavClick(item)}
                    >
                      {templateId === 'editorial-zine' ? (
                        <span className="font-mono text-[10px] font-semibold text-primary tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      ) : (
                        renderNavIcon(item.iconName)
                      )}
                      <span className="nav-item__label">{item.label}</span>
                    </Button>
                  )
                })}
              </nav>

              <div className="flex shrink-0 items-center gap-1.5">
                {followBtn}
                {fanCardButton}
                <span className="hidden sm:inline-flex">{viewerAuthButton(false)}</span>
                {themeToggleBtn}
              </div>
            </div>
          </header>

          <PublicPageContent
            background={contentBackground}
            backgroundStyle={bgCssVars}
            className="p-3 sm:p-6"
            blockPage={activePageConfig?.mode === 'block'}
          >
            {children}
            {pageFooter}
          </PublicPageContent>
        </div>
      )}

      {/* ==================== 3. FLOATING-DOCK SHELL (LIQUID PRISM / KINETIC STAGE) ==================== */}
      {shellMode === 'floating-dock' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="layout-header pointer-events-none sticky top-3 z-30 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
            <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-card/80 px-2.5 py-1 shadow-sm backdrop-blur-xl">
              <Button
                variant="ghost"
                size="icon-xs"
                className="sm:hidden"
                aria-label="打开导航菜单"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0 gap-2 rounded-full px-1.5"
                onClick={() => navigateTo('')}
              >
                <Avatar className="size-6 shrink-0 border border-border">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="max-w-[130px] truncate text-xs font-semibold text-foreground sm:max-w-[220px]">
                  {displayName}
                </span>
              </Button>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1.5 rounded-full"
                >
                  <span className="vtsuru-live-dot" />
                  <span>LIVE</span>
                </Badge>
              )}
            </div>

            <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-full border border-border bg-card/80 px-2 py-1 shadow-sm backdrop-blur-xl">
              {followBtn}
              {fanCardButton}
              <span className="hidden sm:inline-flex">{viewerAuthButton(false)}</span>
              {liveRoomUrl && (
                <a
                  href={liveRoomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-foreground no-underline hover:bg-muted md:inline-flex"
                >
                  <span>直播间</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
              {themeToggleBtn}
            </div>
          </header>

          <PublicPageContent
            background={contentBackground}
            backgroundStyle={bgCssVars}
            className="px-3 pt-6 sm:px-6"
            blockPage={activePageConfig?.mode === 'block'}
          >
            {children}
            {pageFooter}
          </PublicPageContent>

          <nav
            aria-label="底部悬浮导航"
            className={`no-scrollbar fixed bottom-3 left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border p-1.5 backdrop-blur-xl sm:bottom-4 site-dock--${templateId}`}
          >
            {navItems.map((item) => {
              const active = activeMenuKey === item.key
              return (
                <SimpleTooltip
                  key={item.key}
                  content={item.label}
                >
                  <Button
                    variant={active ? 'default' : 'ghost'}
                    size="sm"
                    className="nav-item shrink-0 gap-1.5 rounded-full"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleNavClick(item)}
                  >
                    {renderNavIcon(item.iconName)}
                    <span className="nav-item__label hidden sm:inline">{item.label}</span>
                  </Button>
                </SimpleTooltip>
              )
            })}
          </nav>
        </div>
      )}

      {/* ==================== 4. OS-DESKTOP SHELL (ACID DESKTOP 2000) ==================== */}
      {shellMode === 'os-desktop' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="layout-header sticky top-0 z-30 flex h-10 items-center justify-between gap-2 border-b-2 border-primary/50 bg-card/95 px-3 font-mono text-xs backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                <Terminal className="size-3" />
                <span>VTSURU_OS</span>
              </span>
              <span className="hidden truncate text-muted-foreground sm:inline">
                @{userInfo.name} / {displayName}
              </span>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1.5 rounded-[2px]"
                >
                  <span className="vtsuru-live-dot" />
                  <span>ON_AIR</span>
                </Badge>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {followBtn}
              {fanCardButton}
              <span className="hidden sm:inline-flex">{viewerAuthButton(false)}</span>
              <span className="border border-primary/40 bg-background/80 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary tabular-nums">
                {clockText}
              </span>
              {themeToggleBtn}
            </div>
          </header>

          <PublicPageContent
            background={contentBackground}
            backgroundStyle={bgCssVars}
            className="p-3 sm:p-5"
            blockPage={activePageConfig?.mode === 'block'}
          >
            {children}
            {pageFooter}
          </PublicPageContent>

          <footer className="fixed inset-x-0 bottom-0 z-30 flex h-11 items-center gap-2 border-t-2 border-primary/50 bg-card/95 px-2.5 font-mono backdrop-blur-md">
            <Button
              variant="default"
              size="xs"
              className="shrink-0 rounded-none font-bold shadow-[2px_2px_0_var(--foreground)]"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="size-3.5" />
              <span>START</span>
            </Button>
            <nav
              aria-label="桌面任务条"
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
            >
              {navItems.map((item) => {
                const active = activeMenuKey === item.key
                return (
                  <Button
                    key={item.key}
                    variant={active ? 'default' : 'outline'}
                    size="xs"
                    aria-current={active ? 'page' : undefined}
                    className={`nav-item shrink-0 gap-1.5 rounded-none ${
                      active ? 'shadow-[inset_0_-2px_0_var(--primary-foreground)]' : ''
                    }`}
                    onClick={() => handleNavClick(item)}
                  >
                    {renderNavIcon(item.iconName)}
                    <span className="nav-item__label">{item.label}</span>
                  </Button>
                )
              })}
            </nav>
            <span className="hidden shrink-0 text-[11px] text-muted-foreground md:inline">
              {displayName}
            </span>
          </footer>
        </div>
      )}

      {mobileDrawer}
      {fanCard.dialog}
    </div>
  )
}
