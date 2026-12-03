import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SimpleTooltip,
  StatusBadge,
} from '@vtsuru/ui'
import {
  Coins,
  Eye,
  Heart,
  Lock,
  MessageSquare,
  PlugZap,
  Sparkles,
  Unlock,
  Users,
  Video,
} from 'lucide-react'

import { useDanmakuClientStore } from '../stores/danmakuClientStore'
import { useDesktopInfo } from '../stores/infoStore'
import { useObsStore } from '../stores/obsStore'
import { useOverlayWindowStore } from '../stores/overlayWindowStore'
import { useRpcServerStore } from '../stores/rpcServerStore'
import { useDesktopSettings } from '../stores/settingsStore'
import { useVtsStore } from '../stores/vtsStore'
import { useWebFetcherStore } from '../stores/webFetcherStore'

export function ClientStatusBar({ onNavigate }: { onNavigate: (to: string) => void }) {
  const danmakuPhase = useDanmakuClientStore((s) => s.phase)
  const danmakuMode = useDanmakuClientStore((s) => s.mode)
  const fetcherState = useWebFetcherStore((s) => s.state)
  const obsConnected = useObsStore((s) => s.connected)
  const obsStreaming = useObsStore((s) => s.streamActive)
  const currentObsScene = useObsStore((s) => s.currentScene)
  const vtsConnected = useVtsStore((s) => s.connected)
  const vtsFaceFound = useVtsStore((s) => s.faceFound)
  const rpcConnections = useRpcServerStore((s) => s.connections)
  const disconnectRpcClient = useRpcServerStore((s) => s.disconnectClient)

  const officialStats = useDesktopInfo((s) => s.officialStats)
  const hideIncome = useDesktopSettings((s) => s.settings.hideIncomeAmount)

  const danmakuOpen = useOverlayWindowStore((s) => s.danmakuOpen)
  const dmInteractive = useOverlayWindowStore((s) => s.danmakuSettings.interactive)
  const giftOpen = useOverlayWindowStore((s) => s.giftOpen)
  const giftInteractive = useOverlayWindowStore((s) => s.giftSettings.interactive)
  const giftIncomeTotal = useOverlayWindowStore((s) =>
    s.giftList.reduce((sum, g) => sum + g.totalPrice, 0),
  )
  const toggleWindow = useOverlayWindowStore((s) => s.toggleWindow)
  const toggleInteractive = useOverlayWindowStore((s) => s.toggleInteractive)

  return (
    <footer className="h-8 shrink-0 border-t border-border bg-card px-3 flex-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
        <Button
          size="xs"
          variant="ghost"
          className="px-1.5"
          onClick={() => onNavigate('/fetcher')}
        >
          <StatusBadge
            tone={
              danmakuPhase === 'connected'
                ? 'success'
                : danmakuPhase === 'connecting'
                  ? 'warning'
                  : danmakuPhase === 'error'
                    ? 'danger'
                    : 'neutral'
            }
          >
            {danmakuPhase === 'connected'
              ? danmakuMode === 'direct'
                ? '弹幕直连'
                : '开放平台'
              : danmakuPhase === 'connecting'
                ? '连接中'
                : '弹幕离线'}
          </StatusBadge>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          className="px-1.5"
          onClick={() => onNavigate('/fetcher')}
        >
          <StatusBadge
            tone={
              fetcherState === 'connected'
                ? 'info'
                : fetcherState === 'connecting'
                  ? 'warning'
                  : 'neutral'
            }
          >
            上报:
            {fetcherState === 'connected'
              ? '在线'
              : fetcherState === 'connecting'
                ? '重连'
                : '停止'}
          </StatusBadge>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          className="px-1.5 gap-1"
          onClick={() => onNavigate('/live-manage')}
        >
          <Video className="size-3 text-muted-foreground" />
          <span className={obsConnected ? 'text-foreground font-medium' : 'text-muted-foreground'}>
            {obsConnected
              ? `OBS${obsStreaming ? '·推流' : ''}${currentObsScene ? ` (${currentObsScene})` : ''}`
              : 'OBS 未连'}
          </span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          className="px-1.5 gap-1"
          onClick={() => onNavigate('/vts')}
        >
          <Sparkles className="size-3 text-muted-foreground" />
          <span className={vtsConnected ? 'text-foreground font-medium' : 'text-muted-foreground'}>
            {vtsConnected ? (vtsFaceFound ? 'VTS 面捕正常' : 'VTS 已连') : 'VTS 未连'}
          </span>
        </Button>

        <Popover>
          <PopoverTrigger
            render={
              <Button
                size="xs"
                variant="ghost"
                className="px-1.5 gap-1 tabular-nums"
              >
                <PlugZap className="size-3 text-muted-foreground" />
                RPC {rpcConnections.length}
              </Button>
            }
          />
          <PopoverContent className="w-72 p-3 space-y-2">
            <div className="flex-between">
              <span className="text-xs font-semibold">本地 RPC 连接 (:29304)</span>
              <Badge variant="outline">{rpcConnections.length} 活跃</Badge>
            </div>
            {rpcConnections.length === 0 ? (
              <p className="text-xs text-muted-foreground">暂无外部网页连接桌面客户端 RPC。</p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {rpcConnections.map((conn) => (
                  <div
                    key={conn.connId}
                    className="flex-between gap-2 rounded-[var(--radius)] border border-border px-2 py-1 text-xs"
                  >
                    <span className="truncate">{conn.origin}</span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => void disconnectRpcClient(conn.connId)}
                    >
                      断开
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      <Button
        size="xs"
        variant="ghost"
        className="hidden lg:flex items-center gap-3 tabular-nums text-muted-foreground"
        onClick={() => onNavigate('/dashboard')}
      >
        <span className="inline-flex items-center gap-1">
          <Eye className="size-3" /> {officialStats.watchedText}
        </span>
        <span className="inline-flex items-center gap-1">
          <Heart className="size-3" /> {officialStats.likeCount}
        </span>
        <span className="inline-flex items-center gap-1">
          <Users className="size-3" /> {officialStats.onlineCount}
        </span>
        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
          <Coins className="size-3" /> ¥{hideIncome ? '***' : giftIncomeTotal.toFixed(1)}
        </span>
      </Button>

      <div className="flex items-center gap-1 shrink-0">
        <SimpleTooltip content="开关弹幕悬浮窗">
          <Button
            size="xs"
            variant={danmakuOpen ? 'secondary' : 'ghost'}
            onClick={() => void toggleWindow('danmaku')}
            className="gap-1"
          >
            <MessageSquare className="size-3" />
            弹幕窗
          </Button>
        </SimpleTooltip>
        {danmakuOpen && (
          <SimpleTooltip
            content={dmInteractive ? '锁定弹幕窗（开启穿透）' : '解锁弹幕窗（可拖动）'}
          >
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => void toggleInteractive('danmaku')}
              aria-label="切换弹幕窗穿透"
            >
              {dmInteractive ? (
                <Unlock className="size-3" />
              ) : (
                <Lock className="size-3 text-brand" />
              )}
            </Button>
          </SimpleTooltip>
        )}

        <SimpleTooltip content="开关礼物排行悬浮窗">
          <Button
            size="xs"
            variant={giftOpen ? 'secondary' : 'ghost'}
            onClick={() => void toggleWindow('gift')}
            className="gap-1"
          >
            <Coins className="size-3" />
            礼物窗
          </Button>
        </SimpleTooltip>
        {giftOpen && (
          <SimpleTooltip
            content={giftInteractive ? '锁定礼物窗（开启穿透）' : '解锁礼物窗（可拖动）'}
          >
            <Button
              size="icon-xs"
              variant="ghost"
              onClick={() => void toggleInteractive('gift')}
              aria-label="切换礼物窗穿透"
            >
              {giftInteractive ? (
                <Unlock className="size-3" />
              ) : (
                <Lock className="size-3 text-brand" />
              )}
            </Button>
          </SimpleTooltip>
        )}
      </div>
    </footer>
  )
}
