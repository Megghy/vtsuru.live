import { Link, useNavigate } from '@tanstack/react-router'
import { Button, VtsuruLogo } from '@vtsuru/ui'
import { ArrowUpRight, Coins, ExternalLink, Play, Sparkles } from 'lucide-react'

import { useAccount } from '../../../auth/useAccount'
import { EXTERNAL_LINKS } from './indexData'

export function IndexFooter() {
  const navigate = useNavigate()
  const { account, enterDemoMode } = useAccount()

  const handleTryDemo = () => {
    enterDemoMode()
    void navigate({ to: '/manage' })
  }

  return (
    <footer className="border-t border-border/75 bg-background/88 backdrop-blur-md">
      <div className="mx-auto w-full max-w-[1320px] px-4 pt-14 pb-10 sm:px-6 lg:px-8">
        {/* 收尾行动卡 */}
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-brand/14 via-card/95 to-pink-500/12 p-6 sm:p-8 shadow-[var(--shadow-1)]">
          <div className="relative z-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                开始配置你的直播间与个人主页
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                可以只接入单个 OBS 挂件与直播日程，也可以完整搭建包含 OC
                设定、约稿价目与歌单的公开主页。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="brand"
                size="lg"
                onClick={() => void navigate({ to: '/manage' })}
              >
                <Sparkles className="size-4" />
                {account ? '进入主播工作台' : '登录开始使用'}
                <ArrowUpRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => void navigate({ to: '/bili-auth' })}
              >
                <Coins className="size-4 text-amber-500" />
                观众查积分
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={handleTryDemo}
              >
                <Play className="size-3.5" />
                体验演示模式
              </Button>
            </div>
          </div>
        </div>

        {/* 结构化链接栏 */}
        <div className="mt-10 flex flex-col gap-6 border-t border-border/70 pt-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex-center size-8 rounded-lg bg-brand-soft ring-1 ring-brand/25">
              <VtsuruLogo className="size-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-foreground">VTSURU.LIVE</div>
              <div className="text-xs text-muted-foreground">
                BY{' '}
                <a
                  href={EXTERNAL_LINKS.authorBili}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-foreground transition-colors hover:text-brand no-underline"
                >
                  Megghy
                </a>
              </div>
            </div>
          </div>

          <nav
            aria-label="页脚链接"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
          >
            <Link
              to="/docs"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              使用文档
            </Link>
            <Link
              to="/live"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              直播与关注
            </Link>
            <a
              href="/@demo"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              示范主页
            </a>
            <a
              href={EXTERNAL_LINKS.huanxing}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              幻星平台
              <ExternalLink className="size-3 opacity-60" />
            </a>
            <Link
              to="/download"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              下载客户端
            </Link>
            <a
              href={EXTERNAL_LINKS.clientRepo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              GitHub
              <ExternalLink className="size-3 opacity-60" />
            </a>
            <Link
              to="/feedback"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              问题反馈
            </Link>
            <Link
              to="/about"
              className="transition-colors hover:text-foreground no-underline text-muted-foreground"
            >
              关于
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
