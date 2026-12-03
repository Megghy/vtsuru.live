import { getCurrentWindow } from '@tauri-apps/api/window'
import { Button, SimpleTooltip, StatusBadge, VtsuruLogo } from '@vtsuru/ui'
import { Copy, Maximize2, Minus, Radio, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useDesktopInfo } from '../stores/infoStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { gracefulExitDesktopClient } from '../tauri/lifecycle'
import { isTauriRuntime, useClientRuntime } from '../tauri/runtime'

export function WindowBar({ onGoLiveManage }: { onGoLiveManage?: () => void }) {
  const isLive = useDesktopInfo((s) => s.isLiveStreaming)
  const roomTitle = useDesktopInfo((s) => s.roomInfo?.title)
  const version = useClientRuntime((s) => s.version)
  const closeAction = useDesktopSettings((s) => s.settings.closeWindowAction)
  const [maximized, setMaximized] = useState(false)
  const inTauri = isTauriRuntime()

  useEffect(() => {
    if (!inTauri) return
    let active = true
    let unlisten: (() => void) | undefined
    const win = getCurrentWindow()
    void win.isMaximized().then((m) => {
      if (active) setMaximized(m)
    })
    void win
      .onResized(async () => {
        const m = await win.isMaximized().catch(() => false)
        if (active) setMaximized(m)
      })
      .then((fn) => {
        unlisten = fn
      })
    return () => {
      active = false
      unlisten?.()
    }
  }, [inTauri])

  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!inTauri || e.buttons !== 1) return
    const target = e.target as HTMLElement
    if (target.closest('button, a, input, [role="button"]')) return
    void getCurrentWindow()
      .startDragging()
      .catch(() => {})
  }

  return (
    <header
      onMouseDown={handleDragMouseDown}
      className="h-9 shrink-0 select-none border-b border-border bg-card px-3 flex-between gap-2"
    >
      <div className="flex items-center gap-2 min-w-0">
        <VtsuruLogo className="size-4 shrink-0 text-brand" />
        <span className="text-xs font-semibold tracking-tight text-foreground">VTsuru.Client</span>
        {version && (
          <span className="text-[11px] text-muted-foreground tabular-nums">v{version}</span>
        )}
        {isLive && (
          <Button
            size="xs"
            variant="ghost"
            onClick={onGoLiveManage}
            className="gap-1 px-1.5 text-emerald-600 dark:text-emerald-400"
          >
            <StatusBadge tone="success">
              <Radio className="size-3 mr-1" />
              直播中
            </StatusBadge>
          </Button>
        )}
        {roomTitle && (
          <span className="hidden md:inline max-w-[260px] truncate text-xs text-muted-foreground">
            {roomTitle}
          </span>
        )}
      </div>

      {inTauri ? (
        <div className="flex items-center gap-0.5">
          <SimpleTooltip content="最小化">
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => void getCurrentWindow().minimize()}
              aria-label="最小化"
            >
              <Minus className="size-3.5" />
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={maximized ? '还原窗口' : '最大化'}>
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => void getCurrentWindow().toggleMaximize()}
              aria-label={maximized ? '还原窗口' : '最大化'}
            >
              {maximized ? <Copy className="size-3" /> : <Maximize2 className="size-3" />}
            </Button>
          </SimpleTooltip>
          <SimpleTooltip content={closeAction === 'exit' ? '退出客户端' : '最小化到托盘'}>
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => {
                if (closeAction === 'exit') {
                  void gracefulExitDesktopClient()
                } else {
                  void getCurrentWindow().hide()
                }
              }}
              aria-label="关闭窗口"
            >
              <X className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      ) : (
        <StatusBadge tone="neutral">Web 调试宿主</StatusBadge>
      )}
    </header>
  )
}
