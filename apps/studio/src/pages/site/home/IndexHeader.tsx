import { useNavigate } from '@tanstack/react-router'
import { Button, SimpleTooltip, VtsuruLogo } from '@vtsuru/ui'
import { ArrowUpRight, BookOpen, Download, Monitor, Moon, Radio, Sun } from 'lucide-react'

import { useStudioTheme } from '../../../auth/theme'
import { useAccount } from '../../../auth/useAccount'
import type { IndexSectionId } from './useHomeMotion'

interface IndexHeaderProps {
  isScrolled: boolean
  scrollProgress: number
  activeSectionId: IndexSectionId | null
  liveCount: number
}

const NAV_ANCHORS: readonly { id: IndexSectionId; href: string; label: string }[] = [
  { id: 'flagship', href: '#flagship', label: '核心能力' },
  { id: 'obs-widgets', href: '#obs-widgets', label: 'OBS 挂件' },
  { id: 'features', href: '#features', label: '全站功能' },
  { id: 'streamers', href: '#streamers', label: '主播广场' },
]

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

export function IndexHeader({
  isScrolled,
  scrollProgress,
  activeSectionId,
  liveCount,
}: IndexHeaderProps) {
  const navigate = useNavigate()
  const { account } = useAccount()
  const mode = useStudioTheme((state) => state.mode)
  const cycleTheme = useStudioTheme((state) => state.cycleTheme)

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor
  const themeLabel = mode === 'dark' ? '深色模式' : mode === 'light' ? '浅色模式' : '跟随系统'

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-200 ${
        isScrolled
          ? 'bg-background/85 backdrop-blur-lg border-b border-border/80 shadow-[var(--shadow-1)]'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div
        className={`mx-auto flex w-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 transition-[height] duration-200 ${
          isScrolled ? 'h-[54px]' : 'h-[62px]'
        }`}
      >
        <Button
          variant="ghost"
          className="h-auto px-1.5 py-1 gap-2.5 text-left hover:bg-transparent group"
          aria-label="返回顶部"
          onClick={scrollToTop}
        >
          <span
            className={`flex-center size-8 rounded-lg bg-brand-soft ring-1 ring-brand/25 transition-transform duration-200 group-hover:scale-105 ${
              isScrolled ? 'scale-95' : 'scale-100'
            }`}
          >
            <VtsuruLogo className="size-5" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-sm font-bold tracking-tight text-foreground">VTSURU.LIVE</span>
            <span className="text-[10px] font-normal text-muted-foreground mt-0.5">
              主播工具与互动工作台
            </span>
          </span>
        </Button>

        <nav
          aria-label="页面导航"
          className={`hidden md:flex items-center gap-1 rounded-full p-1 transition-colors duration-200 ${
            isScrolled ? 'bg-muted/60 ring-1 ring-border/70' : ''
          }`}
        >
          {NAV_ANCHORS.map((item) => {
            const active = activeSectionId === item.id
            return (
              <a
                key={item.href}
                href={item.href}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 no-underline ${
                  active
                    ? 'bg-card text-brand shadow-[var(--shadow-1)] ring-1 ring-border/70 font-semibold'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                }`}
              >
                {item.label}
              </a>
            )
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="ghost"
            className="hidden sm:inline-flex text-muted-foreground hover:text-foreground"
            onClick={() => void navigate({ to: '/download' })}
          >
            <Download className="size-3.5" />
            <span>客户端</span>
          </Button>

          <Button
            variant="ghost"
            className="hidden sm:inline-flex text-muted-foreground hover:text-foreground"
            onClick={() => void navigate({ to: '/docs' })}
          >
            <BookOpen className="size-3.5" />
            <span>文档</span>
          </Button>

          <Button
            variant="ghost"
            className="hidden sm:inline-flex text-muted-foreground hover:text-foreground"
            onClick={() => void navigate({ to: '/live' })}
          >
            <Radio className={`size-3.5 ${liveCount > 0 ? 'text-emerald-500' : ''}`} />
            <span>直播与关注</span>
            {liveCount > 0 ? (
              <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-600 dark:text-emerald-400 tabular-nums">
                {liveCount}
              </span>
            ) : null}
          </Button>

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

          <Button
            variant="brand"
            onClick={() => void navigate({ to: '/manage' })}
          >
            {account ? (
              <span>
                进入工作台
                {account.name ? (
                  <span className="hidden sm:inline opacity-85 font-normal"> · {account.name}</span>
                ) : null}
              </span>
            ) : (
              <span>登录后台</span>
            )}
            <ArrowUpRight className="size-3.5" />
          </Button>
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
        aria-hidden="true"
      >
        <div
          className="h-full origin-left bg-gradient-to-r from-brand via-sky-400 to-pink-400/90 transition-opacity duration-200"
          style={{
            transform: `scaleX(${scrollProgress})`,
            opacity: isScrolled ? 0.92 : 0,
          }}
        />
      </div>
    </header>
  )
}
