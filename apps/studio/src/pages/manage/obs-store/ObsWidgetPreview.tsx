import { Badge, Button, SimpleTooltip, SurfaceCard } from '@vtsuru/ui'
import { ExternalLink, Eye, Grid, Moon, RefreshCw, Sun } from 'lucide-react'
import { useState } from 'react'

type BackdropMode = 'dark' | 'light' | 'checker'

const BACKDROP_CLASS_MAP: Record<BackdropMode, string> = {
  dark: 'bg-zinc-950',
  light: 'bg-slate-100',
  checker:
    'bg-zinc-900 bg-[linear-gradient(45deg,rgba(148,163,184,0.16)_25%,transparent_25%,transparent_75%,rgba(148,163,184,0.16)_75%),linear-gradient(45deg,rgba(148,163,184,0.16)_25%,transparent_25%,transparent_75%,rgba(148,163,184,0.16)_75%)] bg-[length:20px_20px] bg-[position:0_0,10px_10px]',
}

export interface ObsWidgetPreviewProps {
  widgetId: string
  widgetName: string
  sourceUrl: string
  isDemoMode: boolean
}

export function ObsWidgetPreview({
  widgetId,
  widgetName,
  sourceUrl,
  isDemoMode,
}: ObsWidgetPreviewProps) {
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker')
  const [reloadSeed, setReloadSeed] = useState(0)

  const previewUrl = (() => {
    try {
      const u = new URL(sourceUrl)
      if (isDemoMode) u.searchParams.set('mock', '1')
      if (reloadSeed > 0) u.searchParams.set('_r', String(reloadSeed))
      return u.toString()
    } catch {
      return sourceUrl
    }
  })()

  return (
    <SurfaceCard className="p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-primary" />
          <span className="text-xs font-medium">OBS 实时画布预览</span>
          <Badge variant="outline">{widgetId}</Badge>
        </div>
        <div className="flex items-center gap-1">
          <SimpleTooltip content="暗色背景预览">
            <Button
              variant={backdrop === 'dark' ? 'default' : 'ghost'}
              size="icon"
              onClick={() => setBackdrop('dark')}
            >
              <Moon className="w-3.5 h-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="浅色背景预览">
            <Button
              variant={backdrop === 'light' ? 'default' : 'ghost'}
              size="icon"
              onClick={() => setBackdrop('light')}
            >
              <Sun className="w-3.5 h-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="透明棋盘格预览">
            <Button
              variant={backdrop === 'checker' ? 'default' : 'ghost'}
              size="icon"
              onClick={() => setBackdrop('checker')}
            >
              <Grid className="w-3.5 h-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="刷新预览帧">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setReloadSeed((s) => s + 1)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content="在新窗口打开独立浏览器源">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => window.open(sourceUrl, '_blank', 'noopener,noreferrer')}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      </div>

      <div
        className={`relative w-full h-[290px] rounded-lg border border-border/70 overflow-hidden ${BACKDROP_CLASS_MAP[backdrop]}`}
      >
        <iframe
          key={`${widgetId}:${reloadSeed}`}
          src={previewUrl}
          aria-label={`${widgetName} preview`}
          className="w-full h-full border-0 bg-transparent"
          allow="microphone; autoplay"
        />
      </div>
    </SurfaceCard>
  )
}
