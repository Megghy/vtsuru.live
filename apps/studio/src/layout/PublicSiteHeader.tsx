import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Button, SimpleTooltip, VtsuruLogo } from '@vtsuru/ui'
import { ArrowUpRight, BookOpen, Download, Monitor, Moon, Radio, Sun } from 'lucide-react'

import { useStudioTheme } from '../auth/theme'
import { useAccount } from '../auth/useAccount'

const NAV_LINKS = [
  { to: '/live', label: '直播与关注', icon: Radio },
  { to: '/download', label: '桌面客户端', icon: Download },
  { to: '/docs', label: '使用文档', icon: BookOpen },
] as const

export function PublicSiteHeader() {
  const location = useLocation()
  const navigate = useNavigate()
  const { account } = useAccount()
  const mode = useStudioTheme((state) => state.mode)
  const cycleTheme = useStudioTheme((state) => state.cycleTheme)

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor
  const themeLabel = mode === 'dark' ? '深色模式' : mode === 'light' ? '浅色模式' : '跟随系统'

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border/80 bg-background/85 backdrop-blur-lg shadow-[var(--shadow-1)]">
      <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex-between gap-4">
        <div className="flex items-center gap-5 min-w-0">
          <Link
            to="/"
            className="group flex items-center gap-2.5 shrink-0 no-underline"
          >
            <span className="flex-center size-8 rounded-lg bg-brand-soft ring-1 ring-brand/25 transition-transform duration-200 group-hover:scale-105">
              <VtsuruLogo className="size-5" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-bold text-sm tracking-tight text-foreground">VTSURU.LIVE</span>
              <span className="text-[10px] text-muted-foreground mt-0.5 hidden sm:inline">
                主播工具与互动工作台
              </span>
            </span>
          </Link>

          <nav
            aria-label="主导航"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_LINKS.map((item) => {
              const Icon = item.icon
              const active =
                location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
              return (
                <Button
                  key={item.to}
                  variant="ghost"
                  className={
                    active
                      ? 'bg-brand-soft text-brand font-medium border-brand/20 hover:bg-brand-tint/70 hover:text-brand'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                  onClick={() => void navigate({ to: item.to })}
                >
                  <Icon className="size-3.5" />
                  {item.label}
                </Button>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <SimpleTooltip content={`主题：${themeLabel}（点击切换）`}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={cycleTheme}
              aria-label={`切换明暗主题，当前 ${themeLabel}`}
            >
              <ThemeIcon className="size-4" />
            </Button>
          </SimpleTooltip>
          <Button
            variant="outline"
            className="hidden sm:inline-flex"
            onClick={() => void navigate({ to: '/bili-auth' })}
          >
            观众入口
          </Button>
          <Button
            variant="brand"
            onClick={() => void navigate({ to: '/manage' })}
          >
            {account ? '进入工作台' : '登录后台'}
            <ArrowUpRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </header>
  )
}
