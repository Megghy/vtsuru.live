import './surfaces.css'
import { getSiteTemplate } from '@vtsuru/scene-core/user-page'
import { acquireGoogleFont } from '@vtsuru/shared'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  ScrollArea,
  Separator,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
} from '@vtsuru/ui'
import {
  Calendar,
  ExternalLink,
  FileText,
  Gift,
  Home,
  Menu,
  MessageCircleQuestion,
  MessagesSquare,
  Moon,
  Music,
  Radio,
  Sparkles,
  Sun,
  Terminal,
  Trophy,
  Users,
  Video,
} from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'

import { ImmersiveReturnDock } from '../components/ImmersiveReturnDock'
import { type PublicNavItem, usePublicPage } from '../context/public-page-context'
import { inspectCustomCssAsync } from '../sandbox/css-guard'
import { usePublicSeo } from './use-public-seo'

function renderNavIcon(iconName: string, className = 'size-3.5 shrink-0'): ReactNode {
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

export interface SiteTemplateShellProps {
  children: ReactNode
}

export function SiteTemplateShell({ children }: SiteTemplateShellProps) {
  const {
    userInfo,
    biliInfo,
    pagesSettings,
    activePageConfig,
    activeMenuKey,
    templateId,
    shellMode,
    isDark,
    themeLocked,
    toggleDark,
    mergedTheme,
    themeCssVars,
    resolvedBg,
    bgCssVars,
    navItems,
    navigateTo,
    isDemoFallback,
  } = usePublicPage()

  usePublicSeo()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [clockText, setClockText] = useState(formatClock)

  const isImmersive =
    activePageConfig?.mode === 'custom' && activePageConfig.custom?.immersive === true

  // 1. Load user & template Google Fonts
  const templateDef = getSiteTemplate(templateId)
  const accentFontsKey = (templateDef.accentFonts ?? []).join('|')
  useEffect(() => {
    const families = new Set<string>()
    if (mergedTheme.fontFamily?.trim()) {
      families.add(mergedTheme.fontFamily.trim())
    }
    for (const font of templateDef.accentFonts ?? []) {
      families.add(font)
    }
    const cleanups: Array<() => void> = []
    for (const family of families) {
      const release = acquireGoogleFont(family)
      if (typeof release === 'function') {
        cleanups.push(release)
      }
    }
    return () => {
      for (const fn of cleanups) fn()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mergedTheme.fontFamily, accentFontsKey])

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

  const rootStyle: CSSProperties = {
    ...themeCssVars,
    ...bgCssVars,
  } as CSSProperties

  const handleNavClick = (item: PublicNavItem) => {
    setMobileMenuOpen(false)
    if (item.key === 'home') {
      navigateTo('')
    } else if (item.key.startsWith('page:')) {
      navigateTo(item.key.slice(5))
    } else {
      navigateTo(item.key)
    }
  }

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

  const mobileDrawer = (
    <Sheet
      open={mobileMenuOpen}
      onOpenChange={setMobileMenuOpen}
    >
      <SheetContent
        side="left"
        className="w-72 p-0"
      >
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="flex items-center gap-2 text-sm">
            <Avatar className="size-7 border border-border">
              {avatarUrl && (
                <AvatarImage
                  src={avatarUrl}
                  alt={displayName}
                />
              )}
              <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="truncate">{displayName}</span>
          </SheetTitle>
        </SheetHeader>
        <ScrollArea className="flex-1 p-3">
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
                  className="w-full justify-start gap-2.5"
                  onClick={() => handleNavClick(item)}
                >
                  {renderNavIcon(item.iconName)}
                  <span className="truncate">{item.label}</span>
                </Button>
              )
            })}
          </nav>
        </ScrollArea>
        {liveRoomUrl && (
          <div className="border-t border-border p-3">
            <a
              href={liveRoomUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground no-underline transition-colors hover:bg-muted"
            >
              <Radio className="size-3.5 text-primary" />
              <span>前往 B站直播间</span>
              <ExternalLink className="size-3" />
            </a>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )

  if (isImmersive) {
    return (
      <div
        data-site-template={templateId}
        data-shell-mode={shellMode}
        className={`page-root relative min-h-screen w-full overflow-x-hidden ${isDark ? 'dark' : ''} ${
          resolvedBg ? 'bg-host' : ''
        }`}
        style={rootStyle}
      >
        {resolvedBg && (
          <>
            <div className="page-root__bg-layer" />
            <div className="page-root__scrim-layer" />
          </>
        )}
        <main
          data-host="public-page"
          className="relative z-10 min-h-screen w-full min-w-0"
        >
          {children}
        </main>
        <ImmersiveReturnDock />
      </div>
    )
  }

  return (
    <div
      data-site-template={templateId}
      data-shell-mode={shellMode}
      className={`page-root relative flex min-h-screen w-full flex-col overflow-x-hidden ${isDark ? 'dark' : ''} ${
        resolvedBg ? 'bg-host' : ''
      }`}
      style={rootStyle}
    >
      {resolvedBg && (
        <>
          <div className="page-root__bg-layer" />
          <div className="page-root__scrim-layer" />
        </>
      )}

      {/* ==================== 1. CLASSIC-SIDEBAR SHELL ==================== */}
      {shellMode === 'classic-sidebar' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-border bg-card/85 px-3 backdrop-blur-md md:px-4">
            <div className="flex min-w-0 items-center gap-2">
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
                className="min-w-0 justify-start gap-2 px-1.5"
                onClick={() => navigateTo('')}
              >
                <Avatar className="size-7 shrink-0 border border-border">
                  {avatarUrl && (
                    <AvatarImage
                      src={avatarUrl}
                      alt={displayName}
                    />
                  )}
                  <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="truncate text-sm font-semibold text-foreground">
                  {displayName}
                </span>
              </Button>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1"
                >
                  <Radio className="size-3" />
                  <span>直播中</span>
                </Badge>
              )}
              {isDemoFallback && (
                <Badge
                  variant="outline"
                  className="hidden sm:inline-flex"
                >
                  演示模式
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {liveRoomUrl && (
                <a
                  href={liveRoomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden items-center gap-1 rounded-md border border-border bg-background/80 px-2.5 py-1 text-xs font-medium text-foreground no-underline transition-colors hover:bg-muted sm:inline-flex"
                >
                  <span>直播间</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
              {themeToggleBtn}
            </div>
          </header>

          <div className="flex min-w-0 flex-1">
            <aside className="hidden w-52 shrink-0 flex-col border-r border-border bg-card/75 backdrop-blur-md md:flex">
              <ScrollArea className="flex-1 p-2.5">
                <nav
                  className="flex flex-col gap-1"
                  aria-label="侧栏导航"
                >
                  {navItems.map((item) => {
                    const active = activeMenuKey === item.key
                    return (
                      <Button
                        key={item.key}
                        variant={active ? 'default' : 'ghost'}
                        className="w-full justify-start gap-2"
                        onClick={() => handleNavClick(item)}
                      >
                        {renderNavIcon(item.iconName)}
                        <span className="truncate">{item.label}</span>
                      </Button>
                    )
                  })}
                </nav>
              </ScrollArea>
              <Separator />
              <div className="px-3 py-2.5 text-[11px] text-muted-foreground">
                @{userInfo.name} · VTsuru
              </div>
            </aside>

            <main
              data-host="public-page"
              className="viewer-page-content min-w-0 flex-1 p-3 sm:p-5"
            >
              <div className="mx-auto w-full max-w-[var(--vtsuru-page-max-width,1080px)] min-w-0">
                {children}
              </div>
            </main>
          </div>
        </div>
      )}

      {/* ==================== 2. TOP-BAR SHELL (HUD / ZINE / BRUTALIST) ==================== */}
      {shellMode === 'top-bar' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header
            className={`sticky top-0 z-30 border-b backdrop-blur-md ${
              templateId === 'raw-brutalist'
                ? 'border-b-2 border-foreground bg-card'
                : 'border-border bg-card/85'
            }`}
          >
            <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-3 px-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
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
                  className="h-auto min-w-0 justify-start gap-2 px-1.5 py-1 text-left"
                  onClick={() => navigateTo('')}
                >
                  <Avatar className="size-7 shrink-0 border border-border">
                    {avatarUrl && (
                      <AvatarImage
                        src={avatarUrl}
                        alt={displayName}
                      />
                    )}
                    <AvatarFallback>{displayName.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="truncate text-[10px] tracking-widest text-muted-foreground uppercase">
                      {templateId === 'broadcast-hud'
                        ? `CH // @${userInfo.name}`
                        : templateId === 'raw-brutalist'
                          ? `POSTER // @${userInfo.name}`
                          : `ISSUE // @${userInfo.name}`}
                    </div>
                    <div className="truncate text-xs font-semibold text-foreground">
                      {displayName}
                    </div>
                  </div>
                </Button>
                {isStreaming && (
                  <Badge
                    variant="default"
                    className="hidden gap-1 sm:inline-flex"
                  >
                    <Radio className="size-3" />
                    <span>LIVE</span>
                  </Badge>
                )}
              </div>

              <nav
                className="no-scrollbar hidden min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto md:flex"
                aria-label="顶部导航"
              >
                {navItems.map((item, idx) => {
                  const active = activeMenuKey === item.key
                  return (
                    <Button
                      key={item.key}
                      variant={active ? 'default' : 'ghost'}
                      size="sm"
                      className="shrink-0 gap-1.5"
                      onClick={() => handleNavClick(item)}
                    >
                      {templateId === 'editorial-zine' ? (
                        <span className="text-[10px] opacity-70 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      ) : (
                        renderNavIcon(item.iconName)
                      )}
                      <span>{item.label}</span>
                    </Button>
                  )
                })}
              </nav>

              <div className="flex shrink-0 items-center gap-1.5">{themeToggleBtn}</div>
            </div>
          </header>

          <main
            data-host="public-page"
            className="viewer-page-content min-w-0 flex-1 p-3 sm:p-6"
          >
            <div className="mx-auto w-full max-w-[var(--vtsuru-page-max-width,1080px)] min-w-0">
              {children}
            </div>
          </main>
        </div>
      )}

      {/* ==================== 3. FLOATING-DOCK SHELL (LIQUID PRISM / KINETIC STAGE) ==================== */}
      {shellMode === 'floating-dock' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="pointer-events-none sticky top-3 z-30 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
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
                <span className="max-w-[140px] truncate text-xs font-semibold text-foreground sm:max-w-[220px]">
                  {displayName}
                </span>
              </Button>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1"
                >
                  <Radio className="size-2.5" />
                  <span>LIVE</span>
                </Badge>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-border bg-card/80 px-2 py-1 shadow-sm backdrop-blur-xl">
              {liveRoomUrl && (
                <a
                  href={liveRoomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-foreground no-underline hover:bg-muted sm:inline-flex"
                >
                  <span>直播间</span>
                  <ExternalLink className="size-3" />
                </a>
              )}
              {themeToggleBtn}
            </div>
          </header>

          <main
            data-host="public-page"
            className="viewer-page-content min-w-0 flex-1 px-3 pt-6 sm:px-6"
          >
            <div className="mx-auto w-full max-w-[var(--vtsuru-page-max-width,1080px)] min-w-0">
              {children}
            </div>
          </main>

          <nav
            aria-label="底部悬浮导航"
            className="no-scrollbar fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border border-border bg-popover/85 p-1.5 shadow-lg backdrop-blur-xl"
          >
            {navItems.map((item) => {
              const active = activeMenuKey === item.key
              return (
                <Button
                  key={item.key}
                  variant={active ? 'default' : 'ghost'}
                  size="sm"
                  className="shrink-0 gap-1.5 rounded-full"
                  onClick={() => handleNavClick(item)}
                >
                  {renderNavIcon(item.iconName)}
                  <span className="hidden sm:inline">{item.label}</span>
                </Button>
              )
            })}
          </nav>
        </div>
      )}

      {/* ==================== 4. OS-DESKTOP SHELL (ACID DESKTOP 2000) ==================== */}
      {shellMode === 'os-desktop' && (
        <div className="relative z-10 flex min-h-screen w-full min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-9 items-center justify-between gap-2 border-b-2 border-primary/50 bg-card/95 px-3 font-mono text-xs backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2">
              <Terminal className="size-3.5 shrink-0 text-primary" />
              <span className="font-bold tracking-wider text-primary">VTSURU_OS</span>
              <span className="hidden text-muted-foreground sm:inline">{`// @${userInfo.name}`}</span>
              {isStreaming && (
                <Badge
                  variant="default"
                  className="gap-1"
                >
                  <Radio className="size-2.5" />
                  <span>ON_AIR</span>
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-muted-foreground">{clockText}</span>
              {themeToggleBtn}
            </div>
          </header>

          <main
            data-host="public-page"
            className="viewer-page-content min-w-0 flex-1 p-3 sm:p-5"
          >
            <div className="mx-auto w-full max-w-[var(--vtsuru-page-max-width,1080px)] min-w-0">
              {children}
            </div>
          </main>

          <footer className="fixed inset-x-0 bottom-0 z-30 flex h-11 items-center gap-2 border-t-2 border-primary/50 bg-card/95 px-2.5 font-mono backdrop-blur-md">
            <Button
              variant="outline"
              size="xs"
              className="shrink-0 sm:hidden"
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
                    className="shrink-0 gap-1.5 rounded-none"
                    onClick={() => handleNavClick(item)}
                  >
                    {renderNavIcon(item.iconName)}
                    <span>{item.label}</span>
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
    </div>
  )
}
