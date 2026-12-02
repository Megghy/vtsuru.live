import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Button, SimpleTooltip } from '@vtsuru/ui'
import { ArrowRight, BookOpen, Download, Monitor, Moon, Radio, Sun } from 'lucide-react'

import { useStudioTheme } from '../auth/theme'
import { useAccount } from '../auth/useAccount'

const NAV_LINKS = [
  { to: '/live', label: '直播广场', icon: Radio },
  { to: '/download', label: '桌面客户端', icon: Download },
  { to: '/docs', label: '使用文档', icon: BookOpen },
] as const

export function PublicSiteHeader() {
  const location = useLocation()
  const navigate = useNavigate()
  const { account } = useAccount()
  const { mode, cycleTheme } = useStudioTheme()

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto h-full px-4 flex-between gap-4">
        <div className="flex items-center gap-5 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2 shrink-0"
          >
            <span className="size-7 rounded-md bg-[var(--brand)] text-white flex-center font-bold text-xs">
              VT
            </span>
            <span className="font-semibold text-sm text-foreground">VTsuru</span>
          </Link>

          <nav
            aria-label="主导航"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_LINKS.map((item) => {
              const active =
                location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
              return (
                <Button
                  key={item.to}
                  variant={active ? 'secondary' : 'ghost'}
                  onClick={() => void navigate({ to: item.to })}
                >
                  {item.label}
                </Button>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <SimpleTooltip content="切换明暗主题">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={cycleTheme}
              aria-label="切换明暗主题"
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
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>
    </header>
  )
}
