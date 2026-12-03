import { Link, useLocation } from '@tanstack/react-router'
import { resolveObsSyncChannel } from '@vtsuru/danmaku/engines'
import { buttonVariants, CopyButton, PageHeader } from '@vtsuru/ui'
import { ArrowLeft, Settings2 } from 'lucide-react'

import { useDesktopAuth } from '../stores/desktopAuthStore'

export function ClientPngtuberModelPage() {
  const account = useDesktopAuth((s) => s.account)
  const demo = useDesktopAuth((s) => s.isDemoMode)
  const channel = useLocation({
    select: ({ search }) =>
      resolveObsSyncChannel(typeof search.channel === 'string' ? search.channel : undefined),
  })
  if (!account) return null

  const sourceParams = new URLSearchParams({ id: String(account.id), channel })
  const manageParams = new URLSearchParams({ component: 'pngtuber', channel })
  if (demo) {
    sourceParams.set('demo', '1')
    manageParams.set('demo', '1')
  }
  const sourcePath = `/obs-store/pngtuber?${sourceParams}`

  return (
    <div className="flex flex-col gap-4 p-4">
      <PageHeader
        title="PNGtuber 模型"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/pngtuber"
              search={{ channel }}
              className={buttonVariants({ variant: 'outline' })}
            >
              <ArrowLeft />
              返回音频驱动
            </Link>
            <CopyButton
              text={new URL(sourcePath, window.location.origin).href}
              label="复制 OBS 链接"
            />
            <a
              className={buttonVariants()}
              href={`/manage/obs-store?${manageParams}`}
              target="_blank"
              rel="noreferrer"
            >
              <Settings2 />
              编辑模型
            </a>
          </div>
        }
      />
      <iframe
        title="PNGtuber 模型预览"
        src={sourcePath}
        className="aspect-video w-full rounded-lg border border-border bg-muted"
      />
    </div>
  )
}
